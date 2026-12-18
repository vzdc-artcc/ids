'use server';

import {z} from "zod";
import {after} from "next/server";
import prisma from "@/lib/prisma";
import {requireSession} from "@/lib/session";
import {publicUserSelect} from "@/lib/publicUser";
import {getFlight, isOisEnabled, OisPeek, peekOisRelease, roundUpToMinute} from "@/lib/ois";
import {
    autoRelease,
    autoWhere,
    clearHoldsOf,
    NewTimeResult,
    requestNewOisTime,
    returnToOis,
    withoutOisTime
} from "@/lib/oisRelease";
import {
    compareByAircraftState,
    getOis,
    getReleaseSource,
    getReleaseTimeText,
    ReleaseSource,
    shouldKeepReleaseRequest
} from "@/lib/releaseRequest";
import {formatZuluDate} from "@/lib/date";
import {parseReleaseTime} from "@/lib/releaseTime";
import {QueuedReleaseRequest, RELEASE_MODES, ReleaseRequestWithUser} from "@/types";

const includeStartedBy = {
    startedBy: {
        select: publicUserSelect,
    },
};

export const fetchReleaseRequestsFiltered = async (cid: string, facility: string): Promise<QueuedReleaseRequest[]> => {
    const releaseRequests = await fetchReleaseRequests();
    const queue = releaseRequests.filter((rr) => !rr.released).sort(compareByAircraftState);

    return releaseRequests
        .filter((rr) => rr.startedBy.cid === cid || rr.initFacility === facility)
        .map((rr) => ({
            ...rr,
            queuePosition: queue.filter((q) => q.destination === rr.destination).findIndex((q) => q.id === rr.id),
        }));
}

export const fetchReleaseRequests = async (): Promise<ReleaseRequestWithUser[]> => {
    return prisma.releaseRequest.findMany({
        orderBy: {
            initTime: 'asc',
        },
        include: includeStartedBy,
    });
}

/** Deletes a release request, and frees its slot in OIS. Returns false if someone else already deleted it. */
export const deleteReleaseRequest = async (id: string): Promise<boolean> => {
    await requireSession();

    const requests = await prisma.releaseRequest.findMany({where: {id, ...autoWhere}});
    const {count} = await prisma.releaseRequest.deleteMany({where: {id}});
    after(() => clearHoldsOf(requests));

    return count > 0;
}

/** Deletes expired requests. Frees the OIS slots of aircraft that are still on the ground. */
export const deleteReleaseRequestsById = async (ids: string[]): Promise<number> => {
    await requireSession();

    const requests = await prisma.releaseRequest.findMany({where: {id: {in: ids}, ...autoWhere}});
    const {count} = await prisma.releaseRequest.deleteMany({
        where: {
            id: {
                in: ids,
            },
        },
    });
    after(() => clearHoldsOf(requests, {onlyOnGround: true}));

    return count;
}

export const createReleaseRequest = async (facility: string, formData: FormData) => {

    const releaseRequestZ = z.object({
        callsign: z.string().min(1, "Callsign is required").toUpperCase(),
        origin: z.string().min(3, "Origin must be 3 or 4 characters").max(4, "Origin must be 3 or 4 characters").toUpperCase(),
        // Blank: the filed one, from OIS.
        destination: z.preprocess((value) => value || undefined, z.string().min(3, "Destination must be 3 or 4 characters").max(4, "Destination must be 3 or 4 characters").toUpperCase().optional()),
        aircraftType: z.string().toUpperCase().optional(),
        initState: z.string().toUpperCase().min(1, "Initial state is required"),
        freeText: z.string().toUpperCase().optional(),
    });

    const result = releaseRequestZ.safeParse({
        callsign: formData.get('callsign'),
        origin: formData.get('origin'),
        destination: formData.get('destination'),
        aircraftType: formData.get('aircraftType'),
        initState: formData.get('initState'),
        freeText: formData.get('freeText'),
    });

    if (result.error) {
        return { errors: result.error.issues };
    }

    const session = await requireSession();

    const destination = result.data.destination ?? await getFiledDestination(result.data.callsign);
    if (!destination) {
        return {
            errors: [{
                message: isOisEnabled()
                    ? `No flight plan found for ${result.data.callsign}. Enter the destination.`
                    : 'Destination is required.',
            }],
        };
    }

    const request = await prisma.releaseRequest.create({
        data: {
            callsign: result.data.callsign,
            origin: toIdsAirport(result.data.origin),
            destination: toIdsAirport(destination),
            aircraftType: result.data?.aircraftType,
            freeText: result.data?.freeText,
            initFacility: facility.toUpperCase(),
            initState: result.data.initState,
            startedById: session.user.id,
        },
    });

    // Most flights get their time from OIS right away. The others wait for the TMU, as before.
    const saved = await autoRelease(request);

    // FROM defaults to the controller's facility (ZDC, PCT), and the time is for the airport the pilot filed from anyway.
    const filedDeparture = getOis(saved)?.departure;
    if (filedDeparture && toIdsAirport(filedDeparture) !== saved.origin) {
        const origin = toIdsAirport(filedDeparture);
        await prisma.releaseRequest.updateMany({where: {id: saved.id}, data: {origin}});
        return {request: {...saved, origin}};
    }
    return { request: saved };
}

/** IDS stores US airports without the K: KBOS is BOS. */
const toIdsAirport = (id: string) => id.startsWith('K') && id.length === 4 ? id.substring(1) : id;

/** The destination the pilot filed, or undefined when OIS is off or doesn't know the flight. */
const getFiledDestination = async (callsign: string) => {
    if (!isOisEnabled()) return undefined;
    const flight = await getFlight(callsign, Date.now() + 5000).catch(() => null);
    return flight?.found && flight.arr ? flight.arr : undefined;
}

export type ReleasePeek = {
    callsign: string,
    /** The filed flight plan, for the controller to cross-check: departure → destination type. */
    filed?: string,
    /** Departure → destination only, where space is short. */
    route?: string,
    /** Filed departure and destination, when nobody requested a release yet: the peek can request one. */
    requestable?: { origin: string, destination: string },
    release: string,
    /** Who made the time, when IDS released it. */
    source?: ReleaseSource,
};

const describeOisPeek = (peek: OisPeek): Pick<ReleasePeek, 'release' | 'source'> => {
    if (!peek.found) return {release: 'NO FLIGHT PLAN FOUND'};
    switch (peek.status) {
        case 'ground_stop':
            return {release: 'GROUND STOP'};
        case 'locked':
            return {release: `REL ${formatZuluDate(peek.time!, true)}`};
        case 'proposed':
            return {release: `ABOUT ${formatZuluDate(peek.time!, true)} IF REQUESTED NOW`};
        case 'delay':
            return {release: `ABOUT ${peek.delayMinutes} MIN DELAY IF REQUESTED NOW`};
        case 'unmetered':
            return {release: 'NO DELAY: ANY TIME IF REQUESTED NOW'};
    }
}

/** The release time of any flight, without requesting one: nothing is added or locked. */
export const peekRelease = async (input: string): Promise<ReleasePeek> => {
    await requireSession();

    const callsign = input.trim().toUpperCase();
    const now = Date.now();
    const request = (await prisma.releaseRequest.findMany({where: {callsign}, orderBy: {initTime: 'desc'}}))
        .find((rr) => shouldKeepReleaseRequest(rr, now));

    // A flight with a time needs no question to OIS.
    const peek = !request?.released && isOisEnabled() ? await peekOisRelease(callsign).catch(() => null) : null;
    const plan = peek?.found ? peek.flightPlan : request ? getOis(request) : null;
    const route = plan ? `${plan.departure} → ${plan.arrival}` : undefined;
    const filed = plan ? `${route} ${plan.aircraftType}` : undefined;

    if (request?.released) {
        return {callsign, filed, route, release: `REL ${getReleaseTimeText(request)}`, source: getReleaseSource(request)};
    }
    if (request) {
        const expected = peek ? ` · ${describeOisPeek(peek).release}` : '';
        return {callsign, filed, route, release: `REQUESTED BY ${request.initFacility}, AWAITING TMU${expected}`};
    }
    if (!isOisEnabled()) return {callsign, release: 'NO RELEASE REQUESTED'};
    if (!peek) return {callsign, release: 'NOT AVAILABLE RIGHT NOW'};
    const requestable = peek.found ? {origin: peek.flightPlan.departure, destination: peek.flightPlan.arrival} : undefined;
    return {callsign, filed, route, requestable, ...describeOisPeek(peek)};
}

/**
 * A new time from OIS, with the new state of the aircraft. `readyInput` is when it will be ready, as 2330 or +10, for an
 * aircraft that needs longer; empty means from its state.
 */
export const requestNewReleaseTime = async (id: string, status: string, freeText: string, readyInput: string): Promise<NewTimeResult> => {
    await requireSession();

    let readyAt: Date | undefined;
    if (readyInput.trim()) {
        const now = Date.now();
        const parsed = parseReleaseTime(readyInput, now);
        if (!parsed?.time || parsed.mode !== 'window') {
            return {error: `"${readyInput}" IS NOT A TIME. USE 2330 OR +10.`};
        }
        readyAt = new Date(Math.max(parsed.time.getTime(), roundUpToMinute(now).getTime()));
    }

    const request = await prisma.releaseRequest.update({
        where: {id},
        data: {initState: status, freeText},
    }).catch(() => null);
    if (!request) return {error: 'THIS REQUEST WAS DELETED.'};

    return requestNewOisTime(request, status, readyAt);
}

const releaseTimesZ = z.array(z.object({
    id: z.string(),
    mode: z.enum(RELEASE_MODES),
    time: z.date().nullable(),
}));

/**
 * Releases aircraft, all or none. Requests that were deleted in the meantime are skipped. Returns how many were released.
 * A time typed by the TMU replaces one from OIS, whose slot is freed.
 */
export const setReleaseTimes = async (releases: z.infer<typeof releaseTimesZ>): Promise<number> => {
    await requireSession();

    const parsed = releaseTimesZ.parse(releases);
    const automatic = await prisma.releaseRequest.findMany({where: {id: {in: parsed.map(({id}) => id)}, ...autoWhere}});

    const results = await prisma.$transaction(parsed.map(({id, mode, time}) => {
        const replaced = automatic.find((request) => request.id === id);
        return prisma.releaseRequest.updateMany({
            where: {id},
            data: {
                releaseTime: time,
                released: true,
                condition: mode,
                ...(replaced ? {ois: withoutOisTime(replaced)} : {}),
            },
        });
    }));
    after(() => clearHoldsOf(automatic));

    return results.reduce((total, {count}) => total + count, 0);
}

/** The TMU hands a time they typed back to OIS. */
export const returnReleaseToOis = async (id: string) => {
    await requireSession();

    const request = await prisma.releaseRequest.findUnique({where: {id}});
    if (!request) return {error: 'THE REQUEST NO LONGER EXISTS.'};
    return returnToOis(request);
}

export const removeReleaseTime = async (id: string) => {
    await requireSession();

    const automatic = await prisma.releaseRequest.findMany({where: {id, ...autoWhere}});
    await prisma.releaseRequest.updateMany({
        where: {id},
        data: {
            releaseTime: null,
            released: false,
            condition: null,
            ...(automatic[0] ? {ois: withoutOisTime(automatic[0])} : {}),
        },
    });
    after(() => clearHoldsOf(automatic));
}

export const deleteReleaseRequests = async (onlyPast: boolean) => {
    await requireSession();

    // Clearing all ends the releases still to come, which would otherwise hold up the flights behind them.
    const upcoming = onlyPast ? [] : await prisma.releaseRequest.findMany({
        where: {releaseTime: {gt: new Date()}, ...autoWhere},
    });
    await prisma.releaseRequest.deleteMany({
        where: onlyPast ? {
            releaseTime: {
                lt: new Date(Date.now() - 1000 * 60 * 20),
            },
        } : {},
    });
    after(() => clearHoldsOf(upcoming));
}

export const notifyNewReleaseStatus = async (id: string, status: string, freeText: string) => {
    return prisma.releaseRequest.update({
        where: {
            id,
        },
        data: {
            initState: status,
            freeText: freeText,
        },
        include: includeStartedBy,
    });
}