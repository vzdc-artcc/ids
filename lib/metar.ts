export type FlightCategory = 'VFR' | 'MVFR' | 'IFR' | 'LIFR';

const CATEGORY_COLORS: Record<FlightCategory, string> = {
    VFR: 'green',
    MVFR: 'cyan',
    IFR: 'red',
    LIFR: 'magenta',
};

const METERS_PER_MILE = 1609;
const STRONG_WIND_KT = 25;
// METARs are issued every hour, but some stations stop and keep their last one for days.
const OLD_METAR_MINUTES = 90;

const VISIBILITY = /\s[MP]?(?:(\d+)\s)?(\d+)\/(\d+)SM\b|\s[MP]?(\d+)SM\b/;
const NOTABLE_WEATHER = /^(?:\+|-|VC)?(?:[A-Z]{2})*(?:TS|FZ|SN|PL|GR|SQ|FC)(?:[A-Z]{2})*$/;

/** Without the remarks and trends, which repeat the same codes for other times and places. */
const getObservation = (metar: string) => metar.split(/\s(?:RMK|TEMPO|BECMG)\b/)[0];

/** In statute miles. Undefined if the station does not report it. */
const getVisibility = (observation: string): number | undefined => {
    const miles = observation.match(VISIBILITY);
    if (miles) {
        const [, whole = 0, numerator, denominator, full] = miles;
        return full ? Number(full) : Number(whole) + Number(numerator) / Number(denominator);
    }
    if (/\sCAVOK\b/.test(observation)) return 10;

    const meters = observation.match(/\s(\d{4})(?=\s)/);
    return meters ? Number(meters[1]) / METERS_PER_MILE : undefined;
}

/** In feet, Infinity if there is none. Undefined if the station does not report clouds. */
const getCeiling = (observation: string): number | undefined => {
    const layers = [...observation.matchAll(/\s(?:BKN|OVC|VV)(\d{3})/g)].map(([, height]) => Number(height) * 100);
    if (layers.length > 0) return Math.min(...layers);
    return /\s(?:CLR|SKC|NSC|NCD|CAVOK|FEW\d{3}|SCT\d{3})/.test(observation) ? Infinity : undefined;
}

/** Undefined if there is no METAR, or if it looks like VFR but lacks the visibility or the clouds. */
export const getFlightCategory = (metar: string): FlightCategory | undefined => {
    const observation = getObservation(metar);
    const visibility = getVisibility(observation);
    const ceiling = getCeiling(observation);
    const isBelow = (miles: number, feet: number) => (visibility ?? Infinity) < miles || (ceiling ?? Infinity) < feet;

    if (isBelow(1, 500)) return 'LIFR';
    if (isBelow(3, 1000)) return 'IFR';
    // Exactly 5 miles or 3000 feet is still MVFR.
    if ((visibility ?? Infinity) <= 5 || (ceiling ?? Infinity) <= 3000) return 'MVFR';
    return visibility === undefined || ceiling === undefined ? undefined : 'VFR';
}

export const getMetarColor = (metar: string) => {
    const category = getFlightCategory(metar);
    return category ? CATEGORY_COLORS[category] : 'white';
}

const getAgeInMinutes = (metar: string, now: number): number => {
    const [, day, hour, minute] = metar.match(/\b(\d{2})(\d{2})(\d{2})Z\b/) || [];
    if (!day) return 0;

    const issued = new Date(now);
    issued.setUTCHours(Number(hour), Number(minute), 0, 0);
    // It only has the day of the month, so a later day than today is from the month before.
    if (Number(day) > issued.getUTCDate() + 1) issued.setUTCMonth(issued.getUTCMonth() - 1, Number(day));
    else issued.setUTCDate(Number(day));
    return (now - issued.getTime()) / 60000;
}

/** What a controller should notice without reading the METAR, e.g. "CIG 400" or "FZRA". */
export const getMetarFlags = (metar: string, now: number): string[] => {
    const observation = getObservation(metar);
    const visibility = getVisibility(observation);
    const ceiling = getCeiling(observation);
    const [, speed, gust] = observation.match(/\s(?:\d{3}|VRB)(\d{2,3})(?:G(\d{2,3}))?KT\b/) || [];
    const age = getAgeInMinutes(metar, now);

    return [
        age > OLD_METAR_MINUTES && (age > 24 * 60 ? '24H+ OLD' : `${Math.round(age / 60)}H OLD`),
        visibility !== undefined && visibility < 3 && `VIS ${observation.match(VISIBILITY)?.[0].trim() ?? `${visibility.toFixed(1)}SM`}`,
        ceiling !== undefined && ceiling < 1000 && `CIG ${ceiling}`,
        ...[...observation.matchAll(/\sR(\d{2}[LRC]?)\/([MPV\d]+)FT/g)].map(([, runway, range]) => `RVR ${runway} ${range}`),
        ...observation.split(/\s+/).slice(1).filter((code) => NOTABLE_WEATHER.test(code)),
        Number(gust) >= STRONG_WIND_KT ? `GUST ${Number(gust)}KT` : Number(speed) >= STRONG_WIND_KT && `WIND ${Number(speed)}KT`,
        /\sWS\s/.test(observation) && 'WIND SHEAR',
    ].filter((flag) => typeof flag === 'string');
}

export const getWindAndAltimeter = (metar: string) => {
    const wind = metar.match(/(\d{3}|VRB)\d{2}(G\d{2})?KT/);
    const altimeter = metar.match(/A\d{4}/);

    return {
        wind: wind ? wind[0] : '-',
        altimeter: altimeter ? altimeter[0] : '-',
    };
}
