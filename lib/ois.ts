import {z} from "zod";
import type {OisFlightPlan, OisHold, OisProblem, OisRelease} from "@/types";

// The client of OIS (https://docs-ois.vzdc.org), which meters departures into busy airports and across FCAs. Server only:
// it sends the service account token.

const MINUTE = 60 * 1000;
const CALL_TIMEOUT = 5 * 1000;
const TAXI_CACHE_MS = 5 * MINUTE;
const DEFAULT_TAXI_MINUTES = 10;
const HEALTH_CHECK_INTERVAL = 30 * 1000;
/** Undoing a failed attempt has its own budget, because the attempt often failed by using up its own. */
const UNDO_BUDGET = 8 * 1000;
/** How long after a timeout OIS may still lock the slot it was asked for. */
const LATE_ANSWER_MS = 2 * 1000;
/** A release is valid until this long after its time. */
const WINDOW_END = 2 * MINUTE;

const getConfig = () => {
    const url = process.env.OIS_API_URL;
    const token = process.env.OIS_API_TOKEN;
    // A training IDS must never issue releases that real pilots see.
    if (!url || !token || process.env.TRAINING_MODE === 'true') return null;
    return {url: url.replace(/\/+$/, ''), token};
}

export const isOisEnabled = () => getConfig() !== null;

// Every server bundle loads this module, so the state lives on globalThis.
const state = (globalThis as { oisState?: OisState }).oisState ??= {
    problem: null,
    feedProblem: null,
    checkedAt: 0,
    blockedUntil: 0,
    taxi: new Map(),
};

type OisState = {
    /** Why OIS can't be used right now, for the status lines. Null after the next good answer. */
    problem: OisProblem | null,
    /** From the health check only: OIS answers, but without live VATSIM data its times are stale. */
    feedProblem: OisProblem | null,
    checkedAt: number,
    /** After a 429, OIS refuses every call until then anyway. */
    blockedUntil: number,
    taxi: Map<string, { minutes: number | null, at: number }>,
};

export const getOisProblem = () => isOisEnabled() ? state.problem ?? state.feedProblem : null;

export class OisError extends Error {
    constructor(readonly status: number, readonly code: string) {
        super(`OIS answered ${status || 'nothing'}: ${code}`);
    }
}

/** When OIS itself fails, as opposed to refusing one flight. */
const getProblem = ({status, code}: OisError): OisProblem | null => {
    if (status === 401) return 'TOKEN';
    if (status === 429) return 'LIMIT';
    if (status >= 500) return 'DOWN';
    if (code === 'timeout') return 'TIMEOUT';
    if (code === 'bad_response') return 'FORMAT';
    return null;
}

const record = (error: OisError) => {
    const problem = getProblem(error);
    state.problem = problem;
    if (problem) console.error(`OIS: ${error.message}`);
    return error;
}

const isoDate = z.string().transform((value, ctx) => {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) {
        ctx.addIssue({code: 'custom', message: 'Not a date'});
        return z.NEVER;
    }
    return date;
});

const text = z.string().nullish().transform((value) => value ?? '');

// Only the fields that IDS reads. OIS is before 1.0: a change here makes the flight manual, never an error page.
const flightZ = z.object({
    found: z.boolean(),
    dep: text,
    arr: text,
    aircraft_type: text,
    status: text,
    gdp: z.object({controlled: z.boolean(), edct: isoDate.nullish()}).nullish(),
    ground_stop: z.object({}).nullish(),
    rate_program: z.object({cfr: isoDate.nullish()}).nullish(),
    // `edct` only once a release across the FCA is issued
    fcas: z.array(z.object({fca_id: z.string(), edct: isoDate.nullish()})),
    total_delay_min: z.number().nullish(),
});

const fcaFlightsZ = z.array(z.object({
    callsign: z.string(),
    edct: isoDate.nullish(),
    release_version: z.number().nullish(),
}));

const issuedCfrZ = z.object({wheels_up: isoDate});

const departuresZ = z.object({
    departures: z.array(z.object({
        callsign: z.string(),
        cfr: isoDate.nullish(),
        cfr_version: z.number().nullish(),
        wheels_up_proposed: z.boolean(),
    })),
});

const taxiZ = z.object({avg_min: z.number().nullish()});

const feedStatusZ = z.object({healthy: z.boolean()});

export type OisFlight = z.infer<typeof flightZ>;
export type OisDeparture = z.infer<typeof departuresZ>['departures'][number];

const call = async <T>(method: string, path: string, {body, headers, schema, deadline = Infinity}: {
    body?: unknown,
    headers?: Record<string, string>,
    schema?: z.ZodType<T>,
    /** Every call of one controller action shares this time budget. */
    deadline?: number,
} = {}): Promise<T> => {
    const config = getConfig();
    if (!config) throw new OisError(0, 'disabled');
    if (Date.now() < state.blockedUntil) throw new OisError(429, 'too_many_requests');

    const timeout = Math.min(CALL_TIMEOUT, deadline - Date.now());
    if (timeout <= 0) throw new OisError(0, 'timeout');

    let res: Response;
    try {
        res = await fetch(`${config.url}/api/v1${path}`, {
            method,
            cache: 'no-store',
            headers: {
                Authorization: `Bearer ${config.token}`,
                Accept: 'application/json',
                ...(body === undefined ? {} : {'Content-Type': 'application/json'}),
                ...headers,
            },
            body: body === undefined ? undefined : JSON.stringify(body),
            signal: AbortSignal.timeout(timeout),
        });
    } catch {
        throw record(new OisError(0, 'timeout'));
    }

    if (!res.ok) {
        if (res.status === 429) {
            state.blockedUntil = Date.now() + (Number(res.headers.get('retry-after')) || 30) * 1000;
        }
        const errorBody: unknown = await res.json().catch(() => undefined);
        const code = (errorBody as { error?: unknown } | undefined)?.error;
        throw record(new OisError(res.status, typeof code === 'string' ? code : 'error'));
    }

    if (res.status === 204 || !schema) {
        state.problem = null;
        return undefined as T;
    }

    const parsed = schema.safeParse(await res.json().catch(() => undefined));
    if (!parsed.success) throw record(new OisError(res.status, 'bad_response'));
    state.problem = null;
    return parsed.data;
}

const segment = encodeURIComponent;

const ifMatch = (version: number) => ({'If-Match': `"${version}"`});

const ISSUE_ONLY = {'If-None-Match': '*'};

/** A person, or another tool, holds the release. OIS lets nobody but a person replace it. */
const isHeldElsewhere = ({status, code}: OisError) =>
    status === 409 && (code === 'held_by_person' || code === 'held_by_other_machine');

/** OIS may have made the change although IDS got no usable answer. */
const isUnsure = ({status, code}: OisError) => code === 'timeout' || code === 'bad_response' || code === 'no_release' || status >= 500;

const asOisError = (error: unknown) => {
    if (error instanceof OisError) return error;
    throw error;
}

export const roundUpToMinute = (time: number) => new Date(Math.ceil(time / MINUTE) * MINUTE);

const toHhmm = (date: Date) => date.toISOString().substring(11, 16).replace(':', '');

/**
 * Asks OIS whether it works and has live VATSIM data, at most every 30 s. Without it, a problem would only show once a
 * controller asks for a release.
 */
export const checkOisHealth = async () => {
    if (!isOisEnabled() || Date.now() - state.checkedAt < HEALTH_CHECK_INTERVAL) return;
    state.checkedAt = Date.now();
    try {
        const {healthy} = await call('GET', '/feed/status', {schema: feedStatusZ});
        state.feedProblem = healthy ? null : 'FEED';
    } catch {
        // call() noted the problem.
    }
}

export const getFlight = (callsign: string, deadline?: number) =>
    call('GET', `/public/flight/${segment(callsign)}`, {schema: flightZ, deadline});

export const getDepartures = async (icao: string, deadline?: number) =>
    (await call('GET', `/tmu/departures/${segment(icao)}`, {schema: departuresZ, deadline})).departures;

const getFcaFlight = async (fcaId: string, callsign: string, deadline: number) =>
    (await call('GET', `/flow/fcas/${segment(fcaId)}/traffic`, {schema: fcaFlightsZ, deadline}))
        .find((flight) => flight.callsign === callsign);

const getDeparture = async (departure: string, callsign: string, deadline: number) =>
    (await getDepartures(departure, deadline)).find((flight) => flight.callsign === callsign);

const getTaxiMinutes = async (icao: string, deadline: number) => {
    const cached = state.taxi.get(icao);
    if (cached && Date.now() - cached.at < TAXI_CACHE_MS) return cached.minutes;

    let minutes: number | null = null;
    try {
        minutes = (await call('GET', `/tmu/taxi/${segment(icao)}`, {schema: taxiZ, deadline})).avg_min ?? null;
    } catch {
        // The default is close enough.
    }
    state.taxi.set(icao, {minutes, at: Date.now()});
    return minutes;
}

/** Minutes until the runway, as a share of the airport's average taxi time. */
const TAXI_SHARE: Record<string, (average: number) => number> = {
    READY: () => 0,
    HOLD: () => 0,
    TAXI: (average) => average / 2,
    PUSH: (average) => average,
    RAMP: (average) => average + 5,
};

/** When the aircraft can be at the runway, from its state. OIS gives the first slot from then on. */
export const getReadyTime = async (departure: string, aircraftState: string, now: number, deadline: number) => {
    const share = TAXI_SHARE[aircraftState] ?? TAXI_SHARE.PUSH;
    const average = share(1) > 0 ? await getTaxiMinutes(departure, deadline) ?? DEFAULT_TAXI_MINUTES : 0;
    return roundUpToMinute(now + share(average) * MINUTE);
}

const toMinute = (date: Date) => Math.floor(date.getTime() / MINUTE);

type IssuedHold = OisHold & { time: Date };

/** What an attempt changed in OIS, so that a failure later in it can undo it. */
type Change = {
    hold: OisHold,
    /** Issued by this attempt. Otherwise, it moved a slot that IDS held already. */
    created: boolean,
    /** The time of a moved slot before the attempt. */
    before?: Date | null,
    /** OIS did not answer, so the change may or may not have been made. */
    unsure: boolean,
};

type Changes = Map<string, Change>;

const noteChange = (changes: Changes, change: Change) => {
    const key = `${change.hold.kind}:${change.hold.fcaId ?? ''}`;
    const first = changes.get(key);
    // An attempt can move a slot more than once. What counts is how it was before all of it.
    changes.set(key, first ? {...change, created: first.created, before: first.before} : change);
}

/** Sends one change to OIS and notes it, also when it is unsure whether OIS made it. */
const makeChange = async (
    changes: Changes,
    hold: OisHold,
    before: { created: boolean, before?: Date | null },
    send: () => Promise<IssuedHold>,
): Promise<IssuedHold> => {
    try {
        const issued = await send();
        noteChange(changes, {hold: issued, ...before, unsure: false});
        return issued;
    } catch (error) {
        if (isUnsure(asOisError(error))) noteChange(changes, {hold, ...before, unsure: true});
        throw error;
    }
}

/** Issues a release across an FCA, from `ready` on. Moves the one IDS already holds. */
const issueFca = async (fcaId: string, callsign: string, ready: Date, deadline: number, changes: Changes): Promise<IssuedHold> => {
    const path = `/flow/fcas/${segment(fcaId)}/release/${segment(callsign)}`;

    const post = async (headers: Record<string, string>) => {
        const send = (at: Date) => call('POST', path, {body: {ready: toHhmm(at)}, headers, schema: fcaFlightsZ, deadline});
        try {
            return await send(ready);
        } catch (error) {
            // The minute of `ready` ended while the request was on its way.
            if (asOisError(error).status !== 400) throw error;
            return await send(new Date(Math.max(ready.getTime(), Date.now()) + MINUTE));
        }
    }

    const toHold = (mine: boolean, flight?: { edct?: Date | null, release_version?: number | null }): IssuedHold => {
        if (!flight?.edct) throw new OisError(0, 'no_release');
        return {kind: 'fca', fcaId, mine, time: flight.edct, ...(mine && flight.release_version ? {version: flight.release_version} : {})};
    }

    const heldElsewhere = async () => toHold(false, await getFcaFlight(fcaId, callsign, deadline));

    const issue = (headers: Record<string, string>, before: { created: boolean, before?: Date | null }) =>
        makeChange(changes, {kind: 'fca', fcaId, mine: true}, before, async () =>
            toHold(true, (await post(headers)).find((flight) => flight.callsign === callsign)));

    try {
        return await issue(ISSUE_ONLY, {created: true});
    } catch (error) {
        const oisError = asOisError(error);
        if (isHeldElsewhere(oisError)) return heldElsewhere();
        if (oisError.status !== 412) throw error;
    }

    // The flight holds a release already: from an earlier attempt, or the controller wants a new time.
    const current = await getFcaFlight(fcaId, callsign, deadline);
    const version = current?.release_version;
    if (version === null || version === undefined) throw new OisError(0, 'no_version');
    try {
        return await issue(ifMatch(version), {created: false, before: current?.edct});
    } catch (error) {
        if (isHeldElsewhere(asOisError(error))) return heldElsewhere();
        throw error;
    }
}

/**
 * Issues a CFR into a metered airport. Without `wheelsUp` OIS gives its metered slot; with it, OIS locks exactly that
 * time, so IDS only passes one to move the CFR later.
 */
const issueCfr = async (callsign: string, plan: OisFlightPlan, wheelsUp: Date | undefined, deadline: number, changes: Changes): Promise<IssuedHold> => {
    const issue = (headers: Record<string, string>, before: { created: boolean, before?: Date | null }) =>
        makeChange(changes, {kind: 'cfr', mine: true}, before, async () => {
            const {wheels_up} = await call('POST', '/tmu/cfr', {
                body: {callsign, airport: plan.arrival, ...(wheelsUp ? {ready_time: wheelsUp.toISOString()} : {})},
                headers,
                schema: issuedCfrZ,
                deadline,
            });
            return {kind: 'cfr', mine: true, time: wheels_up};
        });

    const heldElsewhere = async (): Promise<IssuedHold> => {
        const cfr = (await getDeparture(plan.departure, callsign, deadline))?.cfr;
        if (!cfr) throw new OisError(0, 'no_release');
        return {kind: 'cfr', mine: false, time: cfr};
    }

    try {
        return await issue(ISSUE_ONLY, {created: true});
    } catch (error) {
        const oisError = asOisError(error);
        if (isHeldElsewhere(oisError)) return heldElsewhere();
        if (oisError.status !== 412) throw error;
    }

    const current = await getDeparture(plan.departure, callsign, deadline);
    const version = current?.cfr_version;
    if (version === null || version === undefined) throw new OisError(0, 'no_version');
    try {
        return await issue(ifMatch(version), {created: false, before: current?.cfr});
    } catch (error) {
        if (isHeldElsewhere(asOisError(error))) return heldElsewhere();
        throw error;
    }
}

/** Returns false if OIS has no such slot. */
const clearHold = async (hold: OisHold, callsign: string, departure: string, deadline: number): Promise<boolean> => {
    if (hold.kind === 'fca' && hold.fcaId) {
        const version = (await getFcaFlight(hold.fcaId, callsign, deadline))?.release_version ?? hold.version;
        if (version === undefined) return false;
        await call('DELETE', `/flow/fcas/${segment(hold.fcaId)}/release/${segment(callsign)}`, {headers: ifMatch(version), deadline});
    } else if (hold.kind === 'cfr') {
        const version = (await getDeparture(departure, callsign, deadline))?.cfr_version;
        if (version === null || version === undefined) return false;
        await call('DELETE', `/tmu/cfr/${segment(callsign)}`, {headers: ifMatch(version), deadline});
    }
    return true;
}

/** Frees the slots that IDS holds, so they don't hold up the flights behind. Failures are only logged. */
export const clearOisHolds = async (callsign: string, ois: Pick<OisRelease, 'departure' | 'holds'>) => {
    const deadline = Date.now() + 8 * 1000;
    await Promise.all(ois.holds.filter(({mine}) => mine).map((hold) =>
        clearHold(hold, callsign, ois.departure, deadline).catch((error) => {
            console.error(`Could not clear the OIS release of ${callsign}:`, error);
        })));
}

const sameHold = (a: OisHold, b: OisHold) => a.kind === b.kind && a.fcaId === b.fcaId;

/**
 * Undoes what a failed attempt changed: clears the slots it issued, and moves the others back to where they were.
 * Returns false if a moved slot is not at its old time again, so a release at that time no longer matches OIS.
 */
const undoChanges = async (changes: Changes, callsign: string, plan: OisFlightPlan, previous?: OisRelease | null): Promise<boolean> => {
    const deadline = Date.now() + UNDO_BUDGET;

    // OIS refuses to issue a slot that the flight holds already. So without an answer, that slot is still as it was.
    const made = [...changes.values()].filter(({hold, created, unsure}) =>
        !(created && unsure && previous?.holds.some((held) => sameHold(held, hold))));

    const results = await Promise.all(made.map(async ({hold, created, before, unsure}) => {
        try {
            if (created) {
                const isCleared = await clearHold(hold, callsign, plan.departure, deadline);
                // OIS may only be about to lock the slot, so look once more.
                if (!isCleared && unsure) {
                    await new Promise((resolve) => setTimeout(resolve, LATE_ANSWER_MS));
                    await clearHold(hold, callsign, plan.departure, deadline);
                }
                return true;
            }
            // OIS gives no slots in the past.
            if (!before || before.getTime() < Date.now()) return false;
            const {time} = hold.kind === 'fca' && hold.fcaId
                ? await issueFca(hold.fcaId, callsign, before, deadline, new Map())
                : await issueCfr(callsign, plan, before, deadline, new Map());
            return toMinute(time) === toMinute(before);
        } catch (error) {
            console.error(`Could not undo the OIS release of ${callsign}:`, error);
            return created;
        }
    }));
    return results.every(Boolean);
}

const latest = (dates: (Date | null | undefined)[]) =>
    new Date(Math.max(...dates.flatMap((date) => date ? [date.getTime()] : [])));

export type OisOutcome =
    | { released: true, time: Date | null, ois: OisRelease }
    | {
    released: false,
    reason: 'not_found' | 'ground_stop' | 'awaiting_edct' | 'slot_too_early' | 'failed',
    ois: OisRelease | null,
    /** A time the flight had before is of no use any more: the aircraft can't make it, or OIS has another one. */
    timeLost?: boolean,
};

/**
 * Gets the release time of a flight from OIS, and locks it there.
 * - A flight that nothing meters is released at any time (`time: null`), and nothing is written to OIS.
 * - A metered flight gets the latest of its slots, and every slot that IDS holds is moved to that time.
 * - It is all or nothing: when one slot can't be issued, the ones this attempt issued are cleared again, and the ones it
 *   moved go back.
 * - IDS can't move an EDCT or the slot of a person. If the aircraft can't make such a slot, it is up to the TMU.
 *
 * `previous` is what the request had from OIS before, when the controller asks for a new time.
 */
export const issueOisRelease = async ({callsign, aircraftState, readyAt, deadline, previous}: {
    callsign: string,
    aircraftState: string,
    readyAt?: Date,
    deadline: number,
    previous?: OisRelease | null,
}): Promise<OisOutcome> => {
    let flight: OisFlight;
    try {
        flight = await getFlight(callsign, deadline);
    } catch {
        return {released: false, reason: 'failed', ois: null};
    }
    if (!flight.found) return {released: false, reason: 'not_found', ois: null};

    const plan: OisFlightPlan = {departure: flight.dep, arrival: flight.arr, aircraftType: flight.aircraft_type};
    if (flight.ground_stop) {
        return {released: false, reason: 'ground_stop', ois: {...plan, auto: false, holds: [], groundStop: true}};
    }

    const edct = flight.gdp?.controlled ? flight.gdp.edct ?? null : null;
    // A GDP meters the flight, but OIS hasn't given it a slot yet: any other time could jump the program.
    if (flight.gdp && !edct) {
        return {released: false, reason: 'awaiting_edct', ois: {...plan, auto: false, holds: []}};
    }
    const metered = !!edct || !!flight.rate_program || flight.fcas.length > 0;

    const holds: IssuedHold[] = [];
    const changes: Changes = new Map();
    try {
        if (metered) {
            const ready = readyAt ?? await getReadyTime(flight.dep, aircraftState, Date.now(), deadline);

            for (const {fca_id} of flight.fcas) {
                holds.push(await issueFca(fca_id, callsign, ready, deadline, changes));
            }
            // After the FCAs, because OIS starts the search for a CFR at the releases the flight holds.
            if (flight.rate_program) {
                holds.push(await issueCfr(callsign, plan, undefined, deadline, changes));
            }

            // The pilot gets one time, so the slots IDS holds move to the latest one, and none is before the aircraft
            // can be ready. Moving an FCA release can make it later still, hence the rounds.
            for (let round = 0; round < 3; round++) {
                const target = latest([ready, edct, ...holds.map(({time}) => time)]);
                // By the minute, because OIS takes no seconds for an FCA: a slot in the same minute can't get closer.
                const behind = holds.filter((hold) => hold.mine && toMinute(hold.time) < toMinute(target));
                if (behind.length === 0) break;

                for (const hold of behind) {
                    holds[holds.indexOf(hold)] = hold.kind === 'fca' && hold.fcaId
                        ? await issueFca(hold.fcaId, callsign, target, deadline, changes)
                        : await issueCfr(callsign, plan, target, deadline, changes);
                }
            }
        }
    } catch (error) {
        console.error(`No automatic release for ${callsign}:`, error);
        const isUndone = await undoChanges(changes, callsign, plan, previous);
        return {released: false, reason: 'failed', ois: {...plan, auto: false, holds: []}, timeLost: !isUndone};
    }

    const time = metered ? latest([edct, ...holds.map(({time}) => time)]) : null;
    // Only a ready time from the controller counts here. The one from the aircraft's state is an estimate, and must not
    // take a slot away that the pilot may still make.
    if (time && time.getTime() + WINDOW_END < Math.max(readyAt?.getTime() ?? 0, Date.now())) {
        await undoChanges(changes, callsign, plan, previous);
        return {released: false, reason: 'slot_too_early', ois: {...plan, auto: false, holds: []}, timeLost: true};
    }

    const newHolds: OisHold[] = [
        ...holds.map(({kind, fcaId, mine, version}) => ({kind, mine, ...(fcaId ? {fcaId} : {}), ...(version ? {version} : {})})),
        ...(edct ? [{kind: 'gdp' as const, mine: false}] : []),
    ];

    // A slot IDS held before that the flight no longer needs, e.g. after a new route.
    const orphans = (previous?.holds || []).filter((hold) => hold.mine && !newHolds.some((held) => sameHold(held, hold)));
    if (orphans.length > 0) {
        await clearOisHolds(callsign, {departure: previous?.departure || plan.departure, holds: orphans});
    }

    // A person in OIS gave the time when IDS could only take theirs. A GDP's EDCT is OIS's own.
    const byPerson = holds.some(({mine}) => !mine);
    return {
        released: true,
        time,
        ois: {...plan, auto: true, holds: newHolds, source: byPerson ? 'ois' : 'auto'},
    };
}

export type OisPeek =
    | { found: false }
    | {
    found: true,
    flightPlan: OisFlightPlan,
    /** locked: a release is issued already; proposed: OIS's slot if the flight asked now, which still moves. */
    status: 'ground_stop' | 'awaiting_edct' | 'locked' | 'proposed' | 'delay' | 'unmetered',
    time?: Date,
    delayMinutes?: number,
};

/** What OIS would give a flight, without asking it to lock anything. */
export const peekOisRelease = async (callsign: string): Promise<OisPeek> => {
    const deadline = Date.now() + CALL_TIMEOUT;
    const flight = await getFlight(callsign, deadline);
    if (!flight.found) return {found: false};

    const flightPlan = {departure: flight.dep, arrival: flight.arr, aircraftType: flight.aircraft_type};
    if (flight.ground_stop) return {found: true, flightPlan, status: 'ground_stop'};

    // The departures list tells a locked time from OIS's proposal; the public flight doesn't.
    const departure = await getDeparture(flight.dep, callsign, deadline).catch(() => undefined);
    if (departure?.cfr && !departure.wheels_up_proposed) return {found: true, flightPlan, status: 'locked', time: departure.cfr};

    const edct = flight.gdp?.controlled ? flight.gdp.edct : null;
    // As when requesting: under a GDP, only its EDCT counts.
    if (flight.gdp && !edct) return {found: true, flightPlan, status: 'awaiting_edct'};
    const locked = [edct, ...flight.fcas.map(({edct}) => edct)].filter((date): date is Date => !!date);
    if (locked.length > 0) return {found: true, flightPlan, status: 'locked', time: latest(locked)};

    const proposed = departure?.cfr ?? flight.rate_program?.cfr;
    if (proposed) return {found: true, flightPlan, status: 'proposed', time: proposed};
    if (flight.rate_program || flight.fcas.length > 0) {
        return {found: true, flightPlan, status: 'delay', delayMinutes: flight.total_delay_min ?? 0};
    }
    return {found: true, flightPlan, status: 'unmetered'};
}
