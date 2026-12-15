import type {ReleaseMode} from "@/types";

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;

export type ReleaseTime = {
    mode: ReleaseMode,
    /** Null means that the aircraft can depart at any time. */
    time: Date | null,
}

/**
 * HHMM zulu as a date, or null if the input is not a time. A time that passed up to 2 hours ago is in the past, so that
 * 2300 entered at 2301 is not tomorrow. Any other time is the next one.
 */
export const parseZuluTime = (input: string, now: number): Date | null => {
    const match = input.trim().match(/^([01]\d|2[0-3]):?([0-5]\d)Z?$/i);
    if (!match) return null;

    const date = new Date(now);
    date.setUTCHours(Number(match[1]), Number(match[2]), 0, 0);

    const difference = date.getTime() - now;
    if (difference < -2 * HOUR) {
        date.setUTCDate(date.getUTCDate() + 1);
    } else if (difference >= 22 * HOUR) {
        date.setUTCDate(date.getUTCDate() - 1);
    }
    return date;
}

/** Understands NOW, ANY, 2300, and +5 (minutes from now). B or A before a time means airborne before or after it. */
export const parseReleaseTime = (input: string, now: number): ReleaseTime | null => {
    const text = input.trim().toUpperCase();
    if (text === 'ANY') return {mode: 'window', time: null};
    if (text === 'NOW') return {mode: 'window', time: new Date(now)};

    const match = text.match(/^([AB]?)\s*(\+\s*\d{1,3}|\d{2}:?\d{2}Z?)$/);
    if (!match) return null;

    const mode = match[1] === 'A' ? 'after' : match[1] === 'B' ? 'before' : 'window';
    const time = match[2].startsWith('+')
        ? new Date(now + Number(match[2].substring(1)) * MINUTE)
        : parseZuluTime(match[2], now);

    return time && {mode, time};
}

/** The first time to offer when spacing aircraft: one interval after the last release, but not in the past. */
export const getNextReleaseTime = (lastRelease: Date | undefined, minutes: number, now: number): Date =>
    new Date(Math.max((lastRelease?.getTime() ?? 0) + minutes * MINUTE, Math.ceil(now / MINUTE) * MINUTE));

export const spaceReleaseTimes = (ids: string[], first: Date, minutes: number) =>
    ids.map((id, index) => ({
        id,
        mode: 'window' as const,
        time: new Date(first.getTime() + index * minutes * MINUTE),
    }));
