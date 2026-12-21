import type {Change} from "@/hooks/useOnChange";
import {formatZuluDate} from "@/lib/date";
import type {NewMessage} from "@/lib/messageStore";

// Above this number, one line has their names instead.
const MAX_SIGMET_MESSAGES = 3;

const REGIONS: Record<string, SigmetRegion> = {
    'US EAST': 'Eastern',
    'US CENTRAL': 'Central',
    'US WEST': 'Western',
};

export type SigmetRegion = 'Eastern' | 'Central' | 'Western';

/** A SIGMET in the format of the AviationWeather.gov API. It has more fields that are not used. */
export type SigmetResponse = {
    firName: string,
    seriesId: string,
    hazard: string,
    qualifier: string | null,
    base: number | null,
    top: number | null,
    dir: string | null,
    spd: string | null,
    validTimeFrom: number,
    validTimeTo: number,
    rawSigmet: string,
}

export type Sigmet = {
    /** Names like 12E and PAPA 2 are used again later, so this also has the start time. */
    id: string,
    name: string,
    region: SigmetRegion,
    hazard: string,
    qualifier: string,
    altitudes: string,
    /** Where it moves to, or empty if the SIGMET does not say. */
    movement: string,
    /** Where it is, as the SIGMET says it, e.g. "VA MD DC", "DE NJ CSTL WTRS" or "FL AND FL CSTL WTRS". */
    area: string,
    /** In zulu time. The end is from the text, because the API often has an earlier one. */
    validFrom: string,
    validUntil: string,
    text: string,
}

const formatAltitudes = (base: number | null, top: number | null) => {
    const [low, high] = [base, top].map((feet) => feet === null ? null : `FL${String(Math.round(feet / 100)).padStart(3, '0')}`);
    if (low && high) return `${low}-${high}`;
    if (high) return `TOP ${high}`;
    return low ? `ABV ${low}` : '';
}

const formatMovement = (dir: string | null, spd: string | null) => {
    if (dir === null || spd === null) return '';
    return Number(spd) === 0 ? 'STNR' : `MOV ${dir.padStart(3, '0')}° ${spd}KT`;
}

// The line between the end time and the points, like "MT" or "DE NJ MD NC VA CSTL WTRS" (only their coastal waters).
// Anything else there falls back to the states and lakes it names.
const getArea = (text: string) => {
    const line = text.match(/VALID UNTIL \S+\s+([\s\S]*?)\nFROM /)?.[1].trim().replace(/\s+/g, ' ') ?? '';
    return /^[A-Z]+( [A-Z]+)*$/.test(line) ? line : [...new Set(line.match(/\b[A-Z]{2}\b/g))].join(' ');
}

// Either "0155Z" or with the day before it, like "142009".
const getEndTime = (text: string) => {
    const time = text.match(/VALID UNTIL (?:\d{2})?(\d{4})Z?\s/)?.[1];
    return time && `${time}z`;
}

/** The domestic SIGMETs of the US, Eastern first. The feed also has those of the rest of the world. */
export const parseSigmets = (sigmets: SigmetResponse[]): Sigmet[] => sigmets
    .filter(({firName}) => firName in REGIONS)
    .map(({firName, seriesId, hazard, qualifier, base, top, dir, spd, validTimeFrom, validTimeTo, rawSigmet}) => ({
        id: `${seriesId}-${validTimeFrom}`,
        name: seriesId,
        region: REGIONS[firName],
        hazard,
        qualifier: qualifier || '',
        altitudes: formatAltitudes(base, top),
        movement: formatMovement(dir, spd),
        area: getArea(rawSigmet),
        validFrom: formatZuluDate(new Date(validTimeFrom * 1000), true),
        validUntil: getEndTime(rawSigmet) ?? formatZuluDate(new Date(validTimeTo * 1000), true),
        text: rawSigmet,
    }))
    .sort((a, b) => Number(b.region === 'Eastern') - Number(a.region === 'Eastern'));

/** For SIGMETs by ID. One that ended is not news. */
export const describeNewSigmets = (changes: Change<Sigmet>[]): NewMessage[] => {
    const issued = changes.flatMap(({from, to}) => to && !from ? [to] : []);

    if (issued.length > MAX_SIGMET_MESSAGES) {
        return [{
            text: `${issued.length} NEW SIGMETS: ${issued.map(({name}) => name).join(', ')}`,
            priority: 'medium',
            wrap: true,
        }];
    }

    return issued.map(({name, qualifier, hazard, area, altitudes, validUntil}) => ({
        text: [
            [`SIGMET ${name}:`, qualifier, hazard, area].filter(Boolean).join(' '),
            altitudes,
            `UNTIL ${validUntil}`,
        ].filter(Boolean).join(', '),
        priority: 'medium',
        wrap: true,
    }));
}
