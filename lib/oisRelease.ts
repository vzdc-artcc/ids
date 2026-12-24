import type {Prisma, ReleaseRequest} from "@/generated/prisma/client";
import prisma from "@/lib/prisma";
import {clearOisHolds, getDepartures, getFlight, isOisEnabled, issueOisRelease, OisDeparture, OisOutcome} from "@/lib/ois";
import {getOis, isReleaseExpired, shouldKeepReleaseRequest, toIdsAirport} from "@/lib/releaseRequest";
import type {OisHold, OisRelease} from "@/types";

// Release requests whose time comes from OIS: the database side of lib/ois.ts.

const MINUTE = 60 * 1000;
/** A controller waits for the answer when submitting, so all calls of one request share this budget. */
const SUBMIT_BUDGET = 8 * 1000;
/** An automatic ANY never expires by itself. Sync deletes it once the aircraft is gone, or after this long. */
const ANY_MAX_AGE = 90 * MINUTE;
const SYNC_COOLDOWN = 5 * 1000;
/** A request made at most this long ago may still be waiting for its time from OIS. */
const IN_FLIGHT = SUBMIT_BUDGET + 2 * 1000;
const TWIN_CHECK_INTERVAL = 500;

/** Requests whose time came from OIS, and that no person has changed since. */
export const autoWhere = {ois: {path: ['auto'], equals: true}} satisfies Prisma.ReleaseRequestWhereInput;

const toJson = (ois: OisRelease) => ois as Prisma.InputJsonObject;

/** The request as saved with `data`. */
const merge = (request: ReleaseRequest, data: Partial<Omit<ReleaseRequest, 'ois'>> & { ois?: Prisma.InputJsonObject }): ReleaseRequest =>
    ({...request, ...data, ois: (data.ois ?? request.ois) as Prisma.JsonValue});

/** The text for a controller when OIS gave no time. Nothing about how OIS works. */
export const getPendingText = (reason: Extract<OisOutcome, { released: false }>['reason']) => {
    switch (reason) {
        case 'not_found':
            return 'NO FLIGHT PLAN FOUND';
        case 'ground_stop':
            return 'GROUND STOP';
        case 'awaiting_edct':
            return 'AWAITING EDCT';
        case 'slot_too_early':
            return 'ITS SLOT IS BEFORE IT IS READY';
        case 'failed':
            return 'NO AUTOMATIC TIME';
    }
}

/**
 * The departure the pilot filed, when the request says otherwise: FROM starts as the controller's facility (ZDC, PCT),
 * and the time is for the filed airport anyway.
 */
const filedOrigin = (request: ReleaseRequest, ois: OisRelease | null | undefined) => {
    if (!ois?.departure) return {};
    const origin = toIdsAirport(ois.departure);
    return origin === request.origin ? {} : {origin};
}

/** What a request takes from its twin: the time, and the holds without owning them. */
const sharedWith = (request: ReleaseRequest, twin: ReleaseRequest, twinOis: OisRelease) => ({
    released: true,
    releaseTime: twin.releaseTime,
    condition: twin.condition,
    ois: toJson({...twinOis, holds: twinOis.holds.map((hold) => ({...hold, mine: false}))}),
    ...filedOrigin(request, twinOis),
});

/** Another active request for the same flight, which shares its release. */
const findTwin = async (callsign: string, exceptIds: string[], {withTime = false} = {}) => {
    const now = Date.now();
    const twins = await prisma.releaseRequest.findMany({
        where: {callsign, id: {notIn: exceptIds}, released: true, ...autoWhere},
        orderBy: {initTime: 'desc'},
    });
    // A request stays for a while after its time. It still owns its slot then, but a flight that missed it needs a new one.
    return twins.find((twin) => shouldKeepReleaseRequest(twin, now) && !(withTime && isReleaseExpired(twin, now)));
}

/**
 * Hands a request whose time a TMU typed in IDS back to OIS. The TMU's time stays until OIS gives one,
 * so a flight OIS can't time keeps it.
 */
export const returnToOis = async (request: ReleaseRequest): Promise<{ request: ReleaseRequest } | { error: string }> => {
    if (!isOisEnabled()) return {error: 'AUTOMATIC TIMES ARE OFF.'};
    if (getOis(request)?.auto) return {request};

    // Saved only while the TMU's time is as it was: a TMU may change it meanwhile.
    const unchanged = {id: request.id, released: request.released, releaseTime: request.releaseTime};

    const twin = await findTwin(request.callsign, [request.id], {withTime: true});
    const twinOis = twin && getOis(twin);
    if (twin && twinOis) {
        const data = sharedWith(request, twin, twinOis);
        const {count} = await prisma.releaseRequest.updateMany({where: unchanged, data});
        return count > 0 ? {request: merge(request, data)} : {error: 'THE TIME CHANGED MEANWHILE.'};
    }

    const outcome = await issueOisRelease({
        callsign: request.callsign,
        aircraftState: request.initState,
        deadline: Date.now() + SUBMIT_BUDGET,
    });
    if (!outcome.released) return {error: `${request.callsign}: ${getPendingText(outcome.reason)}. THE TIME STAYS.`};

    const data = {released: true, releaseTime: outcome.time, condition: 'window', ois: toJson(outcome.ois), ...filedOrigin(request, outcome.ois)};
    const {count} = await prisma.releaseRequest.updateMany({where: unchanged, data});
    if (count === 0) {
        await clearOisHolds(request.callsign, outcome.ois);
        return {error: 'THE TIME CHANGED MEANWHILE.'};
    }
    return {request: merge(request, data)};
}

/**
 * Saves a new request, and gives it its time from OIS. Returns the request as saved.
 *
 * Two controllers can request the same flight at the same moment. If both asked OIS, the second would move the slot of the
 * first, whose controller then has a time that OIS no longer knows. The lock makes the second one see the first, also when
 * they reach different instances of the IDS. It is held only to save the request, not while OIS answers.
 */
export const createRelease = async (data: Prisma.ReleaseRequestUncheckedCreateInput): Promise<ReleaseRequest> => {
    if (!isOisEnabled()) return prisma.releaseRequest.create({data});

    const {request, first} = await prisma.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${data.callsign}))`;
        const first = await tx.releaseRequest.findFirst({
            where: {callsign: data.callsign, released: false, initTime: {gt: new Date(Date.now() - IN_FLIGHT)}},
            orderBy: {initTime: 'asc'},
            select: {id: true, initTime: true},
        });
        return {request: await tx.releaseRequest.create({data}), first};
    });

    // OIS gave the first one no time, so it is up to the TMU, for this one too.
    if (first && !await waitForAnswer(first)) return request;
    return autoRelease(request);
}

/** Waits until a request has its time, or is deleted. Returns false if it still has none when OIS must have answered. */
const waitForAnswer = async ({id, initTime}: Pick<ReleaseRequest, 'id' | 'initTime'>) => {
    while (Date.now() < initTime.getTime() + IN_FLIGHT) {
        const request = await prisma.releaseRequest.findUnique({where: {id}, select: {released: true, ois: true}});
        if (!request || request.released) return true;
        // OIS answered with the flight plan only.
        if (request.ois) return false;
        await new Promise((resolve) => setTimeout(resolve, TWIN_CHECK_INTERVAL));
    }
    return false;
}

const autoRelease = async (request: ReleaseRequest): Promise<ReleaseRequest> => {
    // A second request for the same flight gets the same time, and must not move or clear the release of the first.
    const twin = await findTwin(request.callsign, [request.id], {withTime: true});
    const twinOis = twin && getOis(twin);
    if (twin && twinOis) {
        const data = sharedWith(request, twin, twinOis);
        const {count} = await prisma.releaseRequest.updateMany({where: {id: request.id, released: false}, data});
        return count > 0 ? merge(request, data) : request;
    }

    const outcome = await issueOisRelease({
        callsign: request.callsign,
        aircraftState: request.initState,
        deadline: Date.now() + SUBMIT_BUDGET,
    });

    if (!outcome.released) {
        if (!outcome.ois) return request;
        // The flight plan still helps the TMU and the controller to cross-check.
        const data = {ois: toJson(outcome.ois), ...filedOrigin(request, outcome.ois)};
        const {count} = await prisma.releaseRequest.updateMany({where: {id: request.id, released: false}, data});
        return count > 0 ? merge(request, data) : request;
    }

    const data = {released: true, releaseTime: outcome.time, condition: 'window', ois: toJson(outcome.ois), ...filedOrigin(request, outcome.ois)};
    // A TMU may have set a time in the meantime, or the controller deleted the request: then nobody uses the slots.
    const {count} = await prisma.releaseRequest.updateMany({where: {id: request.id, released: false}, data});
    if (count === 0) {
        await clearOisHolds(request.callsign, outcome.ois);
        return request;
    }
    return merge(request, data);
}

export type NewTimeResult = { request: ReleaseRequest, warning?: string } | { error: string };

/** A new or later time from OIS, for an aircraft that missed its time or won't be ready. */
export const requestNewOisTime = async (request: ReleaseRequest, aircraftState: string, readyAt: Date | undefined): Promise<NewTimeResult> => {
    const previous = getOis(request);
    if (request.released && !previous?.auto) {
        return {error: 'THE TMU SET THIS TIME. CONTACT THE TMU.'};
    }

    const outcome = await issueOisRelease({
        callsign: request.callsign,
        aircraftState,
        readyAt,
        deadline: Date.now() + SUBMIT_BUDGET,
        previous,
    });

    if (!outcome.released) {
        if (request.released && outcome.timeLost) {
            // The old time would let the aircraft go at a time it can't make, or that OIS no longer has.
            const {count} = await prisma.releaseRequest.updateMany({
                where: {id: request.id, released: true, releaseTime: request.releaseTime, ...autoWhere},
                data: {released: false, releaseTime: null, condition: null, ois: withoutOisTime(request)},
            });
            if (count > 0) await clearHoldsOf([request]);
        }
        return {error: `${request.callsign}: ${getPendingText(outcome.reason)}. AWAITING TMU.`};
    }

    const data = {released: true, releaseTime: outcome.time, condition: 'window', ois: toJson(outcome.ois), ...filedOrigin(request, outcome.ois)};
    const {count} = await prisma.releaseRequest.updateMany({
        where: {id: request.id, OR: [{released: false}, autoWhere]},
        data,
    });
    if (count === 0) {
        await clearOisHolds(request.callsign, outcome.ois);
        return {error: 'THE TMU CHANGED THIS RELEASE MEANWHILE.'};
    }

    const heldByTmu = outcome.ois.holds.some(({kind, mine}) => !mine && kind !== 'gdp');
    return {request: merge(request, data), warning: heldByTmu ? 'TIME SET BY TMU.' : undefined};
}

const sameHold = (a: OisHold, b: OisHold) => a.kind === b.kind && a.fcaId === b.fcaId;

/**
 * The holds that deleting or revoking these requests should free: IDS's own. While another request shares them, it
 * takes them over instead, so that whichever request goes last frees them.
 */
const getHoldsToClear = async (requests: ReleaseRequest[]) => {
    const ids = requests.map(({id}) => id);
    const result: { callsign: string, ois: OisRelease }[] = [];
    for (const request of requests) {
        const ois = getOis(request);
        if (!ois?.auto || !ois.holds.some(({mine}) => mine)) continue;

        const twin = await findTwin(request.callsign, ids);
        const twinOis = twin && getOis(twin);
        if (twin && twinOis) {
            const holds = twinOis.holds.map((hold) => {
                const own = ois.holds.find((mine) => mine.mine && sameHold(mine, hold));
                return own ? {...hold, mine: true, version: own.version} : hold;
            });
            await prisma.releaseRequest.updateMany({where: {id: twin.id, ...autoWhere}, data: {ois: toJson({...twinOis, holds})}});
            continue;
        }
        result.push({callsign: request.callsign, ois});
    }
    return result;
}

/** Frees the OIS slots of these requests, which are about to lose their time. */
export const clearHoldsOf = async (requests: ReleaseRequest[], {onlyOnGround = false} = {}) => {
    if (!isOisEnabled()) return;
    for (const {callsign, ois} of await getHoldsToClear(requests)) {
        if (onlyOnGround) {
            // A flight that departed used its slot, and OIS keeps it as a record.
            const flight = await getFlight(callsign).catch(() => undefined);
            if (!flight?.found || flight.status !== 'ground') continue;
        }
        await clearOisHolds(callsign, ois);
    }
}

/** What a request keeps of OIS after a person changed its time: the flight plan. */
export const withoutOisTime = (request: Pick<ReleaseRequest, 'ois'>) => {
    const ois = getOis(request);
    return ois ? toJson({...ois, auto: false, holds: []}) : undefined;
}

const syncRequest = async (request: ReleaseRequest, ois: OisRelease, departure: OisDeparture | undefined, now: number) => {
    // Not if the request got a new time since it was read: that one is newer than what OIS said here.
    const where = {id: request.id, released: true, releaseTime: request.releaseTime, ...autoWhere};
    // The last time OIS showed for the flight. Only a change of it is news: the departures view shows one time per
    // flight, which is not always the latest of its slots.
    const seenCfr = departure && !departure.wheels_up_proposed ? departure.cfr?.toISOString() : undefined;

    if (request.releaseTime === null) {
        if (departure) {
            // Nothing metered the flight. If a person locked a time since, it counts.
            if (!seenCfr || !departure.cfr) return false;
            const {count} = await prisma.releaseRequest.updateMany({
                where,
                data: {releaseTime: departure.cfr, ois: toJson({...ois, holds: [{kind: 'cfr', mine: false}], cfr: seenCfr, source: 'ois'})},
            });
            return count > 0;
        }
        if (now - request.initTime.getTime() < ANY_MAX_AGE) {
            // Not in its airport's departures any more. Gone only once OIS shows it in the air: a flight OIS can't
            // find may be a pilot who is reconnecting.
            const flight = await getFlight(request.callsign).catch(() => undefined);
            if (!flight?.found || flight.status === 'ground') return false;
        }
        const {count} = await prisma.releaseRequest.deleteMany({where});
        return count > 0;
    }

    // Departed or disconnected: the time stays until it expires, as any other.
    if (!departure) return false;

    if (departure.wheels_up_proposed) {
        // Only a release IDS has seen locked can have been cancelled: right after the issue, OIS may not show it yet.
        if (ois.cfr === undefined) return false;
        // A person in OIS cancelled the release, so it is up to the TMU again.
        const {count} = await prisma.releaseRequest.updateMany({
            where,
            data: {released: false, releaseTime: null, condition: null, ois: toJson({...ois, auto: false, holds: []})},
        });
        // The request forgets its other slots, so nothing would free them later. Not awaited, as in deleteExpired.
        if (count > 0) void clearOisHolds(request.callsign, ois);
        return count > 0;
    }

    if (seenCfr === ois.cfr || !departure.cfr) return false;
    // Only people change a locked release, except a GDP that re-rations its EDCTs.
    const byPerson = ois.holds.some(({kind}) => kind !== 'gdp');
    const changed = {releaseTime: departure.cfr, ois: toJson({...ois, cfr: seenCfr, source: byPerson ? 'ois' : ois.source})};
    // The first look: OIS usually shows the time IDS just issued. A later one means it moved before this sync, and
    // taking it can't release the aircraft early. An earlier one can be the first of several slots, so it is only noted.
    const isNews = ois.cfr !== undefined || departure.cfr.getTime() > request.releaseTime.getTime();
    const data = isNews ? changed : {ois: toJson({...ois, cfr: seenCfr})};
    const {count} = await prisma.releaseRequest.updateMany({where, data});
    return count > 0 && isNews;
}

/**
 * Deletes requests some time after their release, and frees the slots of aircraft that are still on the ground. The TMU
 * page does the same, but nobody may have it open.
 */
const deleteExpired = async (requests: ReleaseRequest[]) => {
    const deleted: ReleaseRequest[] = [];
    for (const request of requests) {
        const {count} = await prisma.releaseRequest.deleteMany({
            where: {id: request.id, released: true, releaseTime: request.releaseTime},
        });
        if (count > 0) deleted.push(request);
    }
    // Not awaited: the websocket server gives up on a slow sync, and then nobody hears about the changes it found.
    void clearHoldsOf(deleted, {onlyOnGround: true}).catch((error) => {
        console.error('Error freeing the OIS slots of expired releases:', error);
    });
}

/** Brings the automatic releases in line with OIS. Returns whether a time changed. */
export const syncOisReleases = async (): Promise<boolean> => {
    if (!isOisEnabled()) return false;

    const now = Date.now();
    const released = await prisma.releaseRequest.findMany({where: {released: true}});
    const requests = released.filter((request) => getOis(request)?.auto && shouldKeepReleaseRequest(request, now));
    await deleteExpired(released.filter((request) => !shouldKeepReleaseRequest(request, now)));

    const byDeparture = new Map<string, { request: ReleaseRequest, ois: OisRelease }[]>();
    for (const request of requests) {
        const ois = getOis(request);
        if (!ois?.departure) continue;
        byDeparture.set(ois.departure, [...(byDeparture.get(ois.departure) || []), {request, ois}]);
    }

    const results = await Promise.all([...byDeparture].map(async ([icao, group]) => {
        let departures: OisDeparture[];
        try {
            departures = await getDepartures(icao);
        } catch {
            return false;
        }
        let changed = false;
        for (const {request, ois} of group) {
            const departure = departures.find(({callsign}) => callsign === request.callsign);
            if (await syncRequest(request, ois, departure, now)) changed = true;
        }
        return changed;
    }));
    return results.includes(true);
}

const syncState = (globalThis as { oisSync?: { running: Promise<boolean> | null, queued: Promise<boolean> | null, lastRun: number } })
    .oisSync ??= {running: null, queued: null, lastRun: 0};

const runSync = async () => {
    const wait = syncState.lastRun + SYNC_COOLDOWN - Date.now();
    if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
    try {
        return await syncOisReleases();
    } catch (error) {
        console.error('Error syncing OIS releases:', error);
        return false;
    } finally {
        syncState.lastRun = Date.now();
    }
}

/**
 * One sync at a time, at most one every few seconds, so that callers can't use up the rate limit of OIS. A call during a
 * sync waits for the next one, which sees every change made before it.
 */
export const requestOisSync = (): Promise<boolean> => {
    if (syncState.queued) return syncState.queued;

    const queued = (syncState.running ?? Promise.resolve(false)).then(() => {
        syncState.queued = null;
        syncState.running = runSync();
        return syncState.running;
    });
    syncState.queued = queued;
    return queued;
}
