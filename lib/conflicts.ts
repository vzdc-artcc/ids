import type {AlertAircraft, ConfidenceReason, ConflictAlert, StarCrossing, StarDescent} from "@/types/conflict-probing";

/** Only for firm conflicts. A maybe is always blue. */
const COLORS = {RED: '#ff5252', YELLOW: '#ffc107'};
export const MAYBE_COLOR = '#8fb8de';
export const TRAFFIC_COLOR = '#78868f';
export const OTHER_COLOR = '#eceff1';

/** Like "4m", or "NOW" if they are already too close. */
export const getTimeToConflict = ({conflict_time_minutes_ahead: minutes}: Pick<ConflictAlert, 'conflict_time_minutes_ahead'>) =>
    minutes < 0.005 ? 'NOW' : `${Math.max(1, Math.round(minutes))}m`;

export const isMaybe = ({confidence}: Pick<ConflictAlert, 'confidence'>) => confidence === 'MAYBE';

export const getConflictColor = (conflict: Pick<ConflictAlert, 'conflict_level' | 'confidence' | 'acknowledged'>) =>
    conflict.acknowledged ? TRAFFIC_COLOR : isMaybe(conflict) ? MAYBE_COLOR : COLORS[conflict.conflict_level];

const REASONS: Record<ConfidenceReason['reason'], string> = {
    UNKNOWN_DESCENT: 'may level off',
    CLIMBING_THROUGH: 'may level off',
    ABOVE_ASSIGNED_ALTITUDE: 'is above its assigned altitude',
    STAR_DESCENT: 'is descending on its STAR',
    STAR_DESCENT_DUE: 'is due to descend',
    COULD_DESCEND: 'could descend',
    COULD_CLIMB: 'could climb',
    ON_HEADING: 'is off its route or has an unknown one',
};

/** Like "AAL1 may level off", or nothing for a firm conflict. */
export const getConfidenceText = ({confidence_reasons}: Pick<ConflictAlert, 'confidence_reasons'>) =>
    (confidence_reasons ?? [])
        .map(({callsign, reason}) => `${callsign} ${REASONS[reason] ?? 'is uncertain'}`)
        .join(', ');

/** The restriction that it descends to at that time. */
export const getCrossing = ({crossings}: StarDescent, minutes: number): StarCrossing | undefined =>
    crossings.find(({mins}) => mins >= minutes) ?? crossings[crossings.length - 1];

/** The flight levels of a restriction, with the line that a chart has at each. */
export const getRestrictions = ({min_altitude: min, max_altitude: max}: StarCrossing) => {
    const toLevel = (altitude: number) => String(Math.round(altitude / 100)).padStart(3, '0');
    if (min !== null && min === max) return [{level: toLevel(min), line: 'underline overline'}];
    return [
        ...(min === null ? [] : [{level: toLevel(min), line: 'underline'}]),
        ...(max === null ? [] : [{level: toLevel(max), line: 'overline'}]),
    ];
}

const LEVEL_FPM = 150;

export const isLevel = ({vertical_speed}: Pick<ConflictAlert, 'vertical_speed'>) => Math.abs(vertical_speed) <= LEVEL_FPM;

/** Also false for a level aircraft that climbs or descends in this conflict. */
export const isPredictedLevel = (aircraft: Pick<ConflictAlert, 'vertical_speed' | 'profile'>) =>
    isLevel(aircraft) && aircraft.profile.every(([, altitude]) => Math.abs(altitude - aircraft.profile[0][1]) < 300);

/** Like "213\u2191", in hundreds of feet. */
export const getAltitudeText = (aircraft: Pick<ConflictAlert, 'altitude' | 'vertical_speed'>) =>
    `${Math.round(aircraft.altitude / 100)}${isLevel(aircraft) ? '' : aircraft.vertical_speed > 0 ? '\u2191' : '\u2193'}`;

type UrgencyFields = Pick<ConflictAlert, 'confidence' | 'conflict_level' | 'conflict_time_minutes_ahead' | 'acknowledged'>;

/** Acknowledged ones last. Firm conflicts first, then the soonest, then the red ones. */
const compareConflicts = (a: UrgencyFields, b: UrgencyFields) =>
    Number(Boolean(a.acknowledged)) - Number(Boolean(b.acknowledged))
    || Number(isMaybe(a)) - Number(isMaybe(b))
    || a.conflict_time_minutes_ahead - b.conflict_time_minutes_ahead
    || Number(b.conflict_level === 'RED') - Number(a.conflict_level === 'RED');

/** The minutes to show of a conflict, with a bit of what follows. */
export const getHorizon = ({conflict_time_minutes_ahead: minutes}: Pick<ConflictAlert, 'conflict_time_minutes_ahead'>) =>
    Math.max(4, minutes * 1.4);

/** Every conflict of every aircraft, with only what the maps show, as the rest is far larger. */
export const toConflictAlerts = (alerts: AlertAircraft[]): ConflictAlert[] =>
    alerts.flatMap((aircraft) => (aircraft.conflicts ?? [aircraft]).map((conflict) => toConflictAlert({...aircraft, ...conflict})));

const toConflictAlert = (aircraft: AlertAircraft): ConflictAlert => ({
    callsign: aircraft.callsign,
    conflicting_callsign: aircraft.conflicting_callsign,
    conflict_level: aircraft.conflict_level,
    conflict_time_minutes_ahead: aircraft.conflict_time_minutes_ahead,
    confidence: aircraft.confidence,
    confidence_reasons: aircraft.confidence_reasons,
    latitude: aircraft.latitude,
    longitude: aircraft.longitude,
    altitude: aircraft.altitude,
    heading: aircraft.heading,
    vertical_speed: aircraft.vertical_speed,
    heading_track: aircraft.on_heading ? aircraft.track ?? undefined : undefined,
    route_deviation: aircraft.route_deviation,
    star_descent: aircraft.star_descent ?? undefined,
    clearance: `${aircraft.cruising_altitude} ${aircraft.route}`,
    profile: aircraft.p_steps
        // There are no steps after the end of the route.
        .filter(({mins, altitude}) => altitude !== null && mins <= getHorizon(aircraft) + 1)
        .map(({mins, altitude}): [number, number] => [mins, Math.round(altitude)]),
    track: [
        [aircraft.longitude, aircraft.latitude],
        ...aircraft.p_steps
            .filter(({mins}) => mins > 0 && mins < aircraft.conflict_time_minutes_ahead)
            .map(({longitude, latitude}): [number, number] => [longitude, latitude]),
        [aircraft.p_longitude, aircraft.p_latitude],
    ],
});

export type ConflictPair = UrgencyFields & Pick<ConflictAlert, 'confidence_reasons' | 'change'> & {
    key: string;
    callsigns: [string, string];
    aircraft: ConflictAlert[];
    /** [longitude, latitude] of the conflict, unless it is now. */
    point?: [number, number];
}

export const getPairKey = ({callsign, conflicting_callsign}: ConflictAlert) =>
    [callsign, conflicting_callsign].toSorted().join('-');

/** Each conflict once, with the most urgent first. */
export const getConflictPairs = (alerts: ConflictAlert[]): ConflictPair[] => {
    const pairs = new Map<string, ConflictPair>();

    for (const aircraft of alerts.toSorted((a, b) => compareConflicts(a, b) || a.callsign.localeCompare(b.callsign))) {
        const {callsign, conflicting_callsign, track} = aircraft;
        const key = getPairKey(aircraft);
        if (pairs.has(key)) continue;

        // Older services send only one conflict per aircraft, which can be with a third one.
        const others = alerts.filter((other) => other.callsign === conflicting_callsign);
        const other = others.find((alert) => getPairKey(alert) === key) ?? others[0];
        const tracks = [track, ...(other?.conflicting_callsign === callsign ? [other.track] : [])];
        const ends = tracks.map((points) => points[points.length - 1]);

        pairs.set(key, {
            key,
            callsigns: [callsign, conflicting_callsign],
            aircraft: other ? [aircraft, other] : [aircraft],
            conflict_level: aircraft.conflict_level,
            conflict_time_minutes_ahead: aircraft.conflict_time_minutes_ahead,
            confidence: aircraft.confidence,
            confidence_reasons: aircraft.confidence_reasons,
            acknowledged: aircraft.acknowledged,
            change: aircraft.change,
            point: getTimeToConflict(aircraft) === 'NOW' ? undefined : [
                ends.reduce((sum, [longitude]) => sum + longitude, 0) / ends.length,
                ends.reduce((sum, [, latitude]) => sum + latitude, 0) / ends.length,
            ],
        });
    }

    return [...pairs.values()];
}

export type ConflictGroup = {
    key: string;
    /** The aircraft that is in all of them, if there are several. */
    hub?: ConflictAlert;
    /** The most urgent first. */
    pairs: ConflictPair[];
}

/** Puts the conflicts of one aircraft together, starting with the one that has the most. Each is in one group. */
export const getConflictGroups = (pairs: ConflictPair[]): ConflictGroup[] => {
    const groups: ConflictGroup[] = [];
    let rest = pairs;

    while (rest.length > 0) {
        const hub = getAircraftInConflict(rest)
            .map(({aircraft}) => ({aircraft, pairs: rest.filter(({callsigns}) => callsigns.includes(aircraft.callsign))}))
            .filter((group) => group.pairs.length > 1)
            // With equally many, prefer the one that changes its altitude.
            .toSorted((a, b) => b.pairs.length - a.pairs.length
                || Number(isPredictedLevel(a.aircraft)) - Number(isPredictedLevel(b.aircraft)))[0];
        if (!hub) break;
        groups.push({key: hub.aircraft.callsign, hub: hub.aircraft, pairs: hub.pairs});
        rest = rest.filter((pair) => !hub.pairs.includes(pair));
    }

    return [...groups, ...rest.map((pair) => ({key: pair.key, pairs: [pair]}))]
        .toSorted((a, b) => pairs.indexOf(a.pairs[0]) - pairs.indexOf(b.pairs[0]));
}

const NEAR_MINUTES = 5;
const FAR_MAYBE_MINUTES = 8;

/** How a map draws the paths to a conflict, so that urgent ones stand out. */
export const getPathStyle = (pair: ConflictPair): 'THICK' | 'THIN' | 'NONE' => {
    const {conflict_time_minutes_ahead: minutes, conflict_level, acknowledged} = pair;
    if (acknowledged || (isMaybe(pair) && minutes > FAR_MAYBE_MINUTES)) return 'NONE';
    return !isMaybe(pair) && (conflict_level === 'RED' || minutes <= NEAR_MINUTES) ? 'THICK' : 'THIN';
}

/** The STAR restriction that one of the aircraft descends to. */
export const getPairCrossing = ({aircraft, conflict_time_minutes_ahead}: ConflictPair) => {
    const star = aircraft.find(({star_descent}) => star_descent)?.star_descent;
    const crossing = star && getCrossing(star, conflict_time_minutes_ahead);
    return crossing && {star: star.star, crossing};
}

export const isOnHeading = ({aircraft}: ConflictPair) => aircraft.some(({heading_track}) => heading_track !== undefined);

/** The keys of the conflicts of one aircraft. */
export const getKeysOf = (pairs: ConflictPair[], callsign: string) =>
    pairs.filter(({callsigns}) => callsigns.includes(callsign)).map(({key}) => key);

/** Each aircraft once, with its most urgent conflict. */
export const getAircraftInConflict = (pairs: ConflictPair[]) => {
    const byCallsign = new Map<string, { aircraft: ConflictAlert, pair: ConflictPair }>();
    for (const pair of pairs) {
        for (const aircraft of pair.aircraft) {
            if (!byCallsign.has(aircraft.callsign)) byCallsign.set(aircraft.callsign, {aircraft, pair});
        }
    }
    return [...byCallsign.values()];
}

/** Like "AAL1 / DAL2: AAL1 may level off". */
export const getPairText = (pair: ConflictPair) =>
    [pair.callsigns.join(' / '), getConfidenceText(pair)].filter(Boolean).join(': ');

export const getAcknowledgeText = (pair: ConflictPair) =>
    [getPairText(pair), pair.change && `Shown again: ${pair.change}`, 'Click to hide until it changes'].filter(Boolean).join('. ');
