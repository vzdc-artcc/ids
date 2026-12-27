import type {
    ConflictExplanation,
    ExplainedConflict,
    NearestAircraft,
    PredictionReason,
    PredictionStage
} from "@/types/conflict-probing";
import {getConfidenceText, getConflictColor} from "@/lib/conflicts";

export const toFeet = (altitude: number) => `${altitude.toLocaleString('en-US')} ft`;

const formatRate = (rate: number) => `${formatSigned(rate)} fpm`;

export const getExplainedColor = ({level, confidence}: Pick<ExplainedConflict, 'level' | 'confidence'>) =>
    getConflictColor({conflict_level: level, confidence});

const COURSES: Record<ConflictExplanation['course'], (explanation: ConflictExplanation) => string> = {
    ROUTE: ({next_waypoint, track}) => `On its route: track ${track}\u00b0 to ${next_waypoint}.`,
    ROUTE_TURNING: ({next_waypoint}) => `On its route to ${next_waypoint}, turning or just seen.`,
    DIRECT: ({next_waypoint, track}) => `Direct to ${next_waypoint}: track ${track}\u00b0.`,
    HEADING: ({track}) => `On a heading: track ${track}\u00b0 is to no fix. Predicted for a few minutes only.`,
    TURNING: () => 'Off its route, turning or just seen. Predicted for a moment only.',
};

const STAR_USES: Record<ConflictExplanation['star_use'], (star: string) => string | null> = {
    NO_STAR: () => null,
    ON_HEADING: (star) => `${star}, not used off its route.`,
    LEVEL: (star) => `${star}, not used while level.`,
    FOLLOWED: (star) => `Descends on the ${star}.`,
    NO_RESTRICTIONS_AHEAD: (star) => `${star}, no restrictions ahead.`,
    CLIMBING: (star) => `${star}, not used in a climb.`,
    ASSIGNED_ALTITUDE_BELOW: (star) => `${star}, not used: a lower altitude is assigned.`,
};

/** What the probe knows about an aircraft, as [topic, text]. */
export const getFacts = (explanation: ConflictExplanation): [string, string][] => {
    const {altitude, altimeter, indicated_altitude, assigned_altitude, vertical_speed, average_vertical_speed, usual_rate} = explanation;
    const {performance, aircraft_type, star, star_use, descent_due_minutes, ground_speed, filed_speed, route_deviation} = explanation;

    return [
        ['Flight plan', `${aircraft_type || 'no type'}, ${explanation.departure} ${explanation.route} ${explanation.arrival}`],
        ['Assigned', [
            assigned_altitude === null ? 'no usable altitude' : toFeet(assigned_altitude),
            explanation.above_assigned_altitude && 'climbed above it, so probably out of date',
        ].filter(Boolean).join(', ')],
        ['Position', `${explanation.latitude.toFixed(3)}, ${explanation.longitude.toFixed(3)}. ${explanation.is_inside ? 'Inside the boundary.'
            : explanation.is_probed ? 'Outside, will get inside.' : 'Outside, not probed.'}`],
        ['Altitude', `${toFeet(altitude)}${indicated_altitude === altitude ? '' : `, ${toFeet(indicated_altitude)} at 29.92 (altimeter ${altimeter})`}`],
        ['Rate', performance
            ? `${formatRate(vertical_speed)}, ${formatRate(average_vertical_speed)} averaged. Usual for ${getPerformanceText(performance, aircraft_type)}: ${usual_rate} fpm.`
            : `${formatRate(vertical_speed)}: level`],
        ['Speed', `${ground_speed} kt GS${Number(filed_speed) ? `, ${filed_speed} kt filed, not used` : ''}`],
        ['Direction', `${COURSES[explanation.course](explanation)} Heading ${explanation.heading}\u00b0.`],
        ['Off route', route_deviation ? `${route_deviation.nm} NM, next fix ${route_deviation.next_waypoint.name}` : ''],
        ['Fixes ahead', explanation.remaining_fixes.map(({name}) => name).join(' ')],
        ['STAR', [
            star && STAR_USES[star_use](star),
            descent_due_minutes !== null && `Due to descend in ${descent_due_minutes} min, so later conflicts are maybes.`,
        ].filter(Boolean).join(' ')],
        ['Restrictions', explanation.crossings.map((crossing) => {
            const {min_altitude: min, max_altitude: max} = crossing;
            const limit = min === max ? `at ${min}` : [min !== null && `at or above ${min}`, max !== null && `at or below ${max}`].filter(Boolean).join(', ');
            return `${crossing.name} ${limit} in ${Math.round(crossing.mins)} min`;
        }).join('; ')],
    ].filter((entry): entry is [string, string] => Boolean(entry[1]));
}

const getPerformanceText = (performance: string, type: string | null) =>
    performance === 'JET' ? `a jet (no data for ${type || 'its type'})`
        : performance === 'PROPELLER' ? `a propeller aircraft (no data for ${type || 'its type'})`
            : `the ${performance}`;

/** The predicted position nearest to this time. */
export const getPosition = <T extends { mins: number }>(steps: T[], mins: number): T | undefined =>
    steps.reduce<T | undefined>((best, step) => !best || Math.abs(step.mins - mins) < Math.abs(best.mins - mins) ? step : best, undefined);

const formatSigned = (value: number) => `${value > 0 ? '+' : value < 0 ? '\u2212' : ''}${Math.abs(value).toLocaleString('en-US')}`;
export const toLevel = (altitude: number) => altitude >= 18000 ? `FL${Math.round(altitude / 100)}` : `${(Math.round(altitude / 100) * 100).toLocaleString('en-US')} ft`;
const formatMinutes = (minutes: number) => String(Math.round(minutes * 10) / 10);

/** In this order. Not red, yellow or blue, as those are for alerts. */
const SEGMENT_COLORS = ['#00a888', '#9887ef', '#0aac23', '#e24d8b'];
// Shorter ones are merged into the one next to them.
const MIN_SEGMENT_MINUTES = 1;
const LEVEL_FEET = 300;

export type Segment = PredictionStage & {
    color: string;
    /** [longitude, latitude] */
    path: [number, number][];
}

/** The stages of the prediction, each with its color and its part of the path. */
export const getSegments = ({stages, steps, remaining_fixes}: ConflictExplanation): Segment[] => {
    const merged = [...stages];
    const getMinutes = ({start_mins, end_mins}: PredictionStage) => end_mins - start_mins;
    const getDirection = ({start_altitude: start, end_altitude: end}: PredictionStage) => Math.abs(end - start) < LEVEL_FEET ? 0 : Math.sign(end - start);

    while (merged.length > 1) {
        const shortest = merged.reduce((best, stage, i) => getMinutes(stage) < getMinutes(merged[best]) ? i : best, 0);
        if (getMinutes(merged[shortest]) >= MIN_SEGMENT_MINUTES && merged.length <= SEGMENT_COLORS.length) break;
        const neighbors = [shortest - 1, shortest + 1].filter((i) => merged[i]);
        const neighbor = neighbors.find((i) => getDirection(merged[i]) === getDirection(merged[shortest]))
            ?? neighbors.toSorted((a, b) => getMinutes(merged[a]) - getMinutes(merged[b]))[0];
        const [first, last] = [merged[Math.min(shortest, neighbor)], merged[Math.max(shortest, neighbor)]];
        merged.splice(Math.min(shortest, neighbor), 2, {
            ...first,
            why: merged[neighbor].why,
            crossing: merged[neighbor].crossing,
            end_mins: last.end_mins,
            end_nm: last.end_nm,
            end_altitude: last.end_altitude,
            end_ground_speed: last.end_ground_speed,
            average_rate: Math.round((last.end_altitude - first.start_altitude) / (last.end_mins - first.start_mins)),
            fixes: [...first.fixes, ...last.fixes.filter((fix) => !first.fixes.includes(fix))],
        });
    }

    return merged.map((stage, i) => {
        const next = merged[i + 1] ?? steps[steps.length - 1];
        const corners = [...steps, ...remaining_fixes]
            .filter(({nm}) => nm > stage.start_nm && nm < stage.end_nm)
            .toSorted((a, b) => a.nm - b.nm);
        return {
            ...stage,
            color: SEGMENT_COLORS[i],
            path: [stage, ...corners, next].map(({longitude, latitude}): [number, number] => [longitude, latitude]),
        };
    });
}

const isLevel = ({start_altitude, end_altitude}: PredictionStage) => Math.abs(start_altitude - end_altitude) < LEVEL_FEET;

const WHY: Record<PredictionReason, (crossing: string | null) => string> = {
    LEVEL: () => 'stays level',
    CLIMB: () => 'climbs to assigned',
    DESCENT: () => 'usual descent',
    ASSIGNED: () => 'at assigned altitude',
    ABOVE_ASSIGNED: () => 'above assigned: a guess',
    STAR_LEVEL: (crossing) => `level until ${crossing}`,
    STAR_STEEP: (crossing) => `steeper for ${crossing}`,
};

/** What happens in a segment, in three lines. */
export const getSegmentLines = (segment: PredictionStage) => {
    const {start_altitude, end_altitude, start_ground_speed: start, end_ground_speed: end} = segment;
    return [
        isLevel(segment) ? `\u2192 ${toLevel(end_altitude)}`
            : `${end_altitude > start_altitude ? '\u2197' : '\u2198'} ${toLevel(start_altitude)} to ${toLevel(end_altitude)}`,
        start === end ? `${start} kt` : `${start} to ${end} kt (${formatSigned(end - start)})`,
        WHY[segment.why](segment.crossing),
    ];
}

export const getSegmentText = (segment: PredictionStage) => [
    `${formatMinutes(segment.start_mins)} to ${formatMinutes(segment.end_mins)} min`,
    `${Math.round(segment.end_nm - segment.start_nm)} NM`,
    segment.fixes.map((fix) => fix ?? 'here').join(' \u2192 '),
    !isLevel(segment) && `${formatSigned(segment.average_rate)} fpm`,
    getSpeedReason(segment),
].filter(Boolean).join(' \u00b7 ');

/** Why its speed changes there. */
const getSpeedReason = (segment: PredictionStage) => {
    if (isLevel(segment)) return 'constant speed';
    const altitude = (segment.start_altitude + segment.end_altitude) / 2;
    if (altitude < 10000) return '250 kt limit';
    return altitude < 29000 ? 'constant IAS' : 'constant Mach';
}

const formatSeparation = ({nm, altitude_diff}: Pick<NearestAircraft, 'nm' | 'altitude_diff'>) => `${nm} NM and ${toFeet(altitude_diff)}`;

const STATES: Record<ExplainedConflict['state'], string> = {
    SHOWN: 'Shown.',
    CONFIRMING: 'Not confirmed, so not shown yet.',
    HELD: 'Shown, but not found in the last update.',
};

export const getConflictText = (conflict: ExplainedConflict) => [
    `${formatSeparation(conflict)} apart in ${formatMinutes(conflict.mins)} min.`,
    conflict.confidence === 'MAYBE' ? `Maybe: ${getConfidenceText(conflict)}.` : 'Firm.',
    STATES[conflict.state],
].join(' ');

export const getNearestText = (nearest: NearestAircraft) =>
    `${formatSeparation(nearest)} apart in ${formatMinutes(nearest.mins)} min${nearest.is_outside ? ', both outside the boundary' : ''}`;
