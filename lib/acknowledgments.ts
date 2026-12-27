import type {ConflictPair} from "@/lib/conflicts";
import {getPairText, getTimeToConflict, isMaybe} from "@/lib/conflicts";
import type {ConflictAlert} from "@/types/conflict-probing";

/** Shown again if it will happen this much earlier than when it was acknowledged. */
const EARLIER_MS = 2 * 60 * 1000;
/** Shown once more when it is this near. */
const NEAR_MINUTES = 3;
/** Missing for longer than this makes it a new conflict. */
const MISSING_MS = 60 * 1000;
/** Forgotten without an update for this long, e.g. because the browser was closed. */
const UNSEEN_MS = 3 * 60 * 1000;
const SEEN_STEP_MS = 60 * 1000;
// Two limits, so that a level aircraft doesn't seem to climb or descend.
const LEVEL_FPM = 150;
const CHANGING_FPM = 300;

type AircraftState = { vertical: number, onHeading: boolean, clearance: string };

/** How a conflict was when the controller acknowledged it. Times are in milliseconds. */
export type Acknowledgment = {
    maybe: boolean;
    red: boolean;
    near: boolean;
    conflictAt: number;
    seenAt: number;
    /** The time of the data that last changed this. */
    updatedAt: number;
    missingSince?: number;
    aircraft: Record<string, AircraftState>;
    /** Why it is shown again. */
    change?: string;
}

/** By the key of the conflict. */
export type Acknowledgments = Record<string, Acknowledgment>;

const isNear = (pair: ConflictPair) => pair.conflict_time_minutes_ahead < NEAR_MINUTES;
const isLost = (pair: ConflictPair) => pair.conflict_level === 'RED' && getTimeToConflict(pair) === 'NOW';

/** A loss of separation, or one that is near and firm, must never be hidden. */
export const canAcknowledge = (pair: ConflictPair) =>
    !isLost(pair) && !(pair.conflict_level === 'RED' && !isMaybe(pair) && isNear(pair));

/** Checks the conflict too, as what is stored can be from newer data. */
export const isAcknowledged = (acknowledgments: Acknowledgments, pair: ConflictPair) => {
    const acknowledgment = acknowledgments[pair.key];
    return acknowledgment !== undefined && !acknowledgment.change && canAcknowledge(pair);
}

export const getAcknowledgeText = (pair: ConflictPair) => [
    getPairText(pair),
    pair.change && `Shown again: ${pair.change}`,
    canAcknowledge(pair) && 'Click to hide until it changes',
].filter(Boolean).join('. ');

const getVertical = ({vertical_speed}: ConflictAlert, previous = 0) => {
    if (Math.abs(vertical_speed) <= LEVEL_FPM) return 0;
    return Math.abs(vertical_speed) >= CHANGING_FPM ? Math.sign(vertical_speed) : previous;
}

const getAircraft = (pair: ConflictPair, previous?: Acknowledgment['aircraft']) =>
    Object.fromEntries(pair.aircraft.map((aircraft): [string, AircraftState] => [aircraft.callsign, {
        vertical: getVertical(aircraft, previous?.[aircraft.callsign]?.vertical),
        onHeading: aircraft.heading_track !== undefined,
        clearance: aircraft.clearance,
    }]));

const getConflictTime = (pair: ConflictPair, now: number) => now + pair.conflict_time_minutes_ahead * 60 * 1000;

export const acknowledge = (pair: ConflictPair, now: number): Acknowledgment => ({
    maybe: isMaybe(pair),
    red: pair.conflict_level === 'RED',
    near: isNear(pair),
    conflictAt: getConflictTime(pair, now),
    seenAt: now,
    updatedAt: now,
    aircraft: getAircraft(pair),
});

/** What changed since it was acknowledged, if it matters. */
const getChange = (pair: ConflictPair, before: Acknowledgment, aircraft: Acknowledgment['aircraft'], now: number) => {
    if (isLost(pair)) return 'separation lost';
    if (before.maybe && !isMaybe(pair)) return 'no longer a maybe';
    if (!before.red && pair.conflict_level === 'RED') return 'now red';
    if ((!before.near && isNear(pair)) || !canAcknowledge(pair)) return `under ${NEAR_MINUTES} min`;
    if (getConflictTime(pair, now) < before.conflictAt - EARLIER_MS) return 'earlier than before';

    for (const [callsign, state] of Object.entries(aircraft)) {
        const previous = before.aircraft[callsign];
        if (!previous) continue;
        if (state.vertical !== 0 && state.vertical !== previous.vertical) {
            return `${callsign} is ${state.vertical > 0 ? 'climbing' : 'descending'}`;
        }
        if (state.onHeading && !previous.onHeading) return `${callsign} left its route`;
        if (state.clearance !== previous.clearance) return `${callsign} has a new altitude or route`;
    }
}

/** The acknowledgments after an update. The same object if nothing changed. */
export const updateAcknowledgments = (acknowledgments: Acknowledgments, pairs: ConflictPair[], now: number): Acknowledgments => {
    const byKey = new Map(pairs.map((pair) => [pair.key, pair]));
    let isChanged = false;

    const entries = Object.entries(acknowledgments).flatMap(([key, before]): [string, Acknowledgment][] => {
        // The other map, or another tab, can be an update ahead. Without this, they would undo each other's changes forever.
        if (now <= before.updatedAt) return [[key, before]];

        const pair = byKey.get(key);
        const isOver = before.missingSince !== undefined && now - before.missingSince > MISSING_MS;
        if (isOver || now - before.seenAt > UNSEEN_MS) {
            isChanged = true;
            return [];
        }
        if (!pair) {
            if (before.missingSince !== undefined) return [[key, before]];
            isChanged = true;
            return [[key, {...before, missingSince: now, updatedAt: now}]];
        }

        const aircraft = getAircraft(pair, before.aircraft);
        const after: Acknowledgment = {
            ...before,
            aircraft,
            missingSince: undefined,
            seenAt: now - before.seenAt > SEEN_STEP_MS ? now : before.seenAt,
            change: before.change ?? getChange(pair, before, aircraft, now),
        };
        if (JSON.stringify(after) === JSON.stringify(before)) return [[key, before]];
        isChanged = true;
        return [[key, {...after, updatedAt: now}]];
    });

    return isChanged ? Object.fromEntries(entries) : acknowledgments;
}
