import type {ReleaseRequest} from "@/generated/prisma/client";
import {AIRCRAFT_STATES, QueuedReleaseRequest} from "@/types";

const MINUTE = 60 * 1000;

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

export const withStatus = (rr: QueuedReleaseRequest, now: number): ReleaseRequestWithStatus => {
    const lowerDate = rr.releaseTime ? new Date(rr.releaseTime.getTime() - MINUTE) : undefined;
    const upperDate = rr.releaseTime ? new Date(rr.releaseTime.getTime() + 2 * MINUTE) : undefined;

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
export const isReleaseExpired = (rr: ReleaseRequest, now: number): boolean => {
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
