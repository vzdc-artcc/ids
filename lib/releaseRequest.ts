import type {ReleaseRequest} from "@/generated/prisma/client";
import {formatZuluDate} from "@/lib/date";
import {AIRCRAFT_STATES, OisRelease, QueuedReleaseRequest} from "@/types";

const MINUTE = 60 * 1000;

/** IDS stores IAD for KIAD. OIS wants the ICAO id. */
export const toIcao = (id: string) => id.length === 3 ? `K${id}` : id;

/** The `ois` column, which Prisma only knows as JSON. */
export const getOis = (rr: Pick<ReleaseRequest, 'ois'>) => rr.ois as OisRelease | null;

/** IDS stores US airports without the K: KBOS is BOS. */
export const toIdsAirport = (id: string) => id.startsWith('K') && id.length === 4 ? id.substring(1) : id;

/** Who made the time of a released request: OIS by itself, a person in OIS, or the TMU in IDS. */
export type ReleaseSource = 'AUTO' | 'OIS MANUAL' | 'IDS MANUAL';

/** For awareness only: one letter, with the detail on hover. */
export const RELEASE_SOURCE_TAGS: Record<ReleaseSource, { tag: string, title: string }> = {
    'AUTO': {tag: 'A', title: 'Automatic (OIS)'},
    'OIS MANUAL': {tag: 'M', title: 'Manual (OIS)'},
    'IDS MANUAL': {tag: 'M', title: 'Manual (IDS)'},
};

export const getReleaseSource = (rr: Pick<ReleaseRequest, 'ois' | 'released'>): ReleaseSource | undefined => {
    if (!rr.released) return undefined;
    const ois = getOis(rr);
    if (!ois?.auto) return 'IDS MANUAL';
    return ois.source === 'ois' ? 'OIS MANUAL' : 'AUTO';
}

/** The filed destination, when the controller typed another one. */
export const getFiledArrivalMismatch = (rr: Pick<ReleaseRequest, 'ois' | 'destination'>) => {
    const ois = getOis(rr);
    return ois && ois.arrival && ois.arrival !== toIcao(rr.destination) ? ois.arrival : undefined;
}

export type ReleaseStatus = 'ACTIVE' | 'SOON' | 'PENDING' | 'EXPIRED';

export type ReleaseRequestWithStatus = QueuedReleaseRequest & {
    status: ReleaseStatus,
    lowerDate?: Date,
    upperDate?: Date,
}

const STATUS_ORDER: Record<ReleaseStatus, number> = {
    EXPIRED: 1,
    ACTIVE: 2,
    SOON: 3,
    PENDING: 4,
};

export const shouldKeepReleaseRequest = (rr: ReleaseRequest, now: number): boolean => {
    if (!rr.released) return true;
    switch (rr.condition) {
        case 'window':
            return !rr.releaseTime || now <= rr.releaseTime.getTime() + 10 * MINUTE;
        case 'before':
            return !rr.releaseTime || now <= rr.releaseTime.getTime() + 5 * MINUTE;
        case 'after':
            return !!rr.releaseTime;
        default:
            return false;
    }
}

/** Aircraft closest to departure first, then the oldest request. */
export const compareByAircraftState = (a: ReleaseRequest, b: ReleaseRequest) =>
    AIRCRAFT_STATES.indexOf(b.initState) - AIRCRAFT_STATES.indexOf(a.initState)
    || a.initTime.getTime() - b.initTime.getTime();

const getStatus = (rr: ReleaseRequest, now: number, lowerDate?: Date, upperDate?: Date): ReleaseStatus => {
    if (!rr.released) return 'PENDING';
    if (!rr.releaseTime || !lowerDate || !upperDate) return 'ACTIVE';

    const releaseTime = rr.releaseTime.getTime();
    switch (rr.condition) {
        case 'window':
            if (now < lowerDate.getTime()) return 'SOON';
            return now <= upperDate.getTime() ? 'ACTIVE' : 'EXPIRED';
        case 'after':
            return now < releaseTime ? 'SOON' : 'ACTIVE';
        case 'before':
            return now <= releaseTime ? 'ACTIVE' : 'EXPIRED';
        default:
            return 'EXPIRED';
    }
}

const getWindow = ({releaseTime}: Pick<ReleaseRequest, 'releaseTime'>) => releaseTime ? {
    lowerDate: new Date(releaseTime.getTime() - MINUTE),
    upperDate: new Date(releaseTime.getTime() + 2 * MINUTE),
} : {};

export const withStatus = (rr: QueuedReleaseRequest, now: number): ReleaseRequestWithStatus => {
    const {lowerDate, upperDate} = getWindow(rr);

    return {...rr, status: getStatus(rr, now, lowerDate, upperDate), lowerDate, upperDate};
}

export const compareByStatus = (a: ReleaseRequestWithStatus, b: ReleaseRequestWithStatus) => {
    if (a.status !== b.status) {
        return STATUS_ORDER[a.status] - STATUS_ORDER[b.status];
    }
    if (a.status === 'PENDING' || a.status === 'SOON') {
        return compareByAircraftState(a, b);
    }
    // Requests released at any time go last.
    return (a.releaseTime?.getTime() ?? Infinity) - (b.releaseTime?.getTime() ?? Infinity)
        || a.initTime.getTime() - b.initTime.getTime();
}

/** Whether the aircraft missed its release. Unlike shouldKeepReleaseRequest, there is no grace period. */
export const isReleaseExpired = (rr: Pick<ReleaseRequest, 'releaseTime' | 'condition'>, now: number): boolean => {
    if (!rr.releaseTime) return false;
    switch (rr.condition) {
        case 'window':
            return now > rr.releaseTime.getTime() + 2 * MINUTE;
        case 'before':
            return now > rr.releaseTime.getTime();
        default:
            return false;
    }
}

export const getReleaseTimeText = (rr: Pick<ReleaseRequest, 'released' | 'releaseTime' | 'condition'>): string => {
    if (!rr.released) return '-/-';

    const {lowerDate, upperDate} = getWindow(rr);
    switch (rr.condition) {
        case 'window':
            return lowerDate && upperDate ? `${formatZuluDate(lowerDate, true)} - ${formatZuluDate(upperDate, true).substring(2)}` : 'ANY';
        case 'before':
            return rr.releaseTime ? `AIRBORNE BEFORE ${formatZuluDate(rr.releaseTime, true)}` : 'ERR';
        case 'after':
            return rr.releaseTime ? `AIRBORNE AFTER ${formatZuluDate(rr.releaseTime, true)}` : 'ERR';
        default:
            return 'ERR';
    }
}
