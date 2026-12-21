import {parseZuluTime} from "@/lib/releaseTime";

/** A facility, with what the text of a notice may call it. */
export type NoticeFacility = {
    id: string,
    names: string[],
    /** Facilities that a notice about this one also concerns. */
    relatedIds: string[],
}

export type ParsedNotice = {
    message: string,
    /** The entry as it was pasted. Only set if the message is shorter. */
    original?: string,
    /** HHMM zulu, or empty if the text has no end time. */
    endTime: string,
}

// For example, 15/0012
const LOG_TIME = /^\d{2}\/\d{4}Z?\s+/i;
// The requesting and the providing facilities at the end, for example PCT:ZDC or N90,ZNY:ZDC
const FACILITY_PAIR = /\s+[A-Z][A-Z0-9]{2}(?:,[A-Z][A-Z0-9]{2})*:[A-Z][A-Z0-9]{2}(?:,[A-Z][A-Z0-9]{2})*$/i;
const NO_INFORMATION = /\s+(?:VOLUME:VOLUME|EXCL:NONE)(?=\s|$)/gi;
const TIME_RANGE = /\b((?:[01]\d|2[0-3])[0-5]\d)Z?\s*-\s*((?:[01]\d|2[0-3])[0-5]\d)Z?\b/i;
const UNTIL = /\bUNTIL\s+((?:[01]\d|2[0-3])[0-5]\d)Z?\b/i;
const RESTRICTION = /\b(?:\d+\s*(?:MIT|MINIT)|STOP|APREQ|CFR|TBM)\b/i;

/** Every line is a notice. Empty and repeated lines are skipped. */
export const splitNotices = (text: string): string[] =>
    [...new Set(text.split('\n').map((line) => line.trim()).filter((line) => line))];

/**
 * Shortens an entry of the National Traffic Management Log to what controllers need. Text that is not a restriction stays
 * as it is.
 */
export const parseNotice = (text: string): ParsedNotice => {
    const endTime = text.match(TIME_RANGE)?.[2] ?? text.match(UNTIL)?.[1] ?? '';
    if (!RESTRICTION.test(text)) return {message: text, endTime};

    const message = text
        .replace(LOG_TIME, '')
        .replace(FACILITY_PAIR, '')
        .replace(NO_INFORMATION, '')
        .replace(TIME_RANGE, '$1-$2z')
        .replace(/\s+/g, ' ')
        .trim();

    return {message, original: message === text ? undefined : text, endTime};
}

export type NoticePart = 'destination' | 'fix' | 'spacing';

// For example, DCA via BULII 40 MIT, or LGA 5 MINIT
const SPACING_RESTRICTION = /^([A-Z0-9]{3,4}(?:[,/][A-Z0-9]{3,4})*)(?:(\s+via\s+)(\S+))?(\s.*?)??(\s*\b)(\d+\s*(?:MIT|MINIT))\b(.*)$/i;

/** Splits miles or minutes in trail into the parts to highlight. Any other text is a single part. */
export const splitRestriction = (text: string): { text: string, part?: NoticePart }[] => {
    const match = text.includes('\n') ? null : text.match(SPACING_RESTRICTION);
    if (!match) return [{text}];

    const [, destination, via = '', fix = '', before = '', space, spacing, after] = match;
    return [
        {text: destination, part: 'destination' as const},
        {text: via},
        {text: fix, part: 'fix' as const},
        {text: before + space},
        {text: spacing, part: 'spacing' as const},
        {text: after},
    ].filter((piece) => piece.text);
}

/** The facilities that the text mentions and their related ones, or all facilities if it does not mention any. */
export const suggestFacilities = (text: string, facilities: NoticeFacility[]): string[] => {
    const words = new Set(text.toUpperCase().match(/[A-Z0-9-]+/g));
    const mentioned = facilities.filter(({names}) => names.some((name) => words.has(name)));
    const ids = new Set(mentioned.flatMap(({id, relatedIds}) => [id, ...relatedIds]));

    return facilities.filter(({id}) => ids.size === 0 || ids.has(id)).map(({id}) => id);
}

/** The end of a notice as a date, null for no end, or undefined if it is not a time. */
export const parseEndTime = (endTime: string, now = Date.now()): Date | null | undefined =>
    endTime.trim() ? parseZuluTime(endTime, now) ?? undefined : null;

export const isNoticeExpired = ({expiresAt}: { expiresAt: Date | null }, now: number | null): boolean =>
    now !== null && !!expiresAt && expiresAt.getTime() <= now;

/** Keeps the order, with the expired notices at the end. */
export const sortNotices = <T extends { expiresAt: Date | null }>(notices: T[], now: number | null): T[] =>
    notices.toSorted((a, b) => Number(isNoticeExpired(a, now)) - Number(isNoticeExpired(b, now)));
