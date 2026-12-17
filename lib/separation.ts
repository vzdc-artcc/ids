import type {AircraftType} from "@/types";

// From FAA Order JO 7110.65BB with Change 3 (07/09/2026), Air Traffic Control.

export type Separation = {
    phase: string,
    /** What is required, like "5 NM" or "2 MIN or 5 NM". */
    required: string,
    /** True if it is because of wake turbulence, and not only the normal minimum. */
    wake: boolean,
    note: string,
}

type Aircraft = Pick<AircraftType, 'designator' | 'aircraftClass' | 'cwt' | 'srs' | 'weight'>;

const CATEGORIES = 'ABCDEFGHI';

// Paragraph 5-5-4: miles behind each leading category, for followers of category A to I. Zero if there is no wake minimum.
const DIRECTLY_BEHIND: Record<string, number[]> = {
    A: [0, 5, 6, 6, 7, 7, 7, 8, 8],
    B: [0, 3, 4, 4, 5, 5, 5, 5, 5],
    C: [0, 0, 0, 0, 3.5, 3.5, 3.5, 5, 5],
    D: [0, 3, 4, 4, 5, 5, 5, 5, 5],
    E: [0, 0, 0, 0, 0, 0, 0, 0, 4],
};

const ON_APPROACH: Record<string, number[]> = {
    ...DIRECTLY_BEHIND,
    B: [0, 3, 4, 4, 5, 5, 5, 5, 6],
    C: [0, 0, 0, 0, 3.5, 3.5, 3.5, 5, 6],
    D: [0, 3, 4, 4, 5, 5, 5, 6, 6],
    F: [0, 0, 0, 0, 0, 0, 0, 0, 4],
};

const TERMINAL_RADAR_NM = 3;
const EN_ROUTE_RADAR_NM = 5;

const getMiles = (minima: Record<string, number[]>, leader: string, follower: string) =>
    minima[leader]?.[CATEGORIES.indexOf(follower)] ?? 0;

/** Paragraph 3-9-6: minutes between two departures from the same runway. Zero if there is no wake minimum. */
const getDepartureMinutes = (leader: string, follower: string) => {
    if (leader === 'A') return follower === 'A' ? 0 : 3;
    if (leader === 'B' || leader === 'D') return follower === 'A' ? 0 : 2;
    if (leader === 'C') return follower >= 'E' ? 2 : 0;
    return leader === 'E' && follower === 'I' ? 2 : 0;
}

const getWakeSeparations = ({cwt: leader}: Aircraft, {cwt: follower}: Aircraft): Separation[] => {
    const minutes = getDepartureMinutes(leader, follower);
    const isSmallBehind = (leaders: string) => follower === 'I' && leaders.includes(leader);
    // Paragraph 3-9-7 and 3-9-6: one minute more, and also behind aircraft that need no time from the full length.
    const intersectionMinutes = minutes ? minutes + 1 : isSmallBehind('FGH') ? 3 : 0;
    const oppositeMinutes = minutes ? minutes + 1 : isSmallBehind('FG') ? 3 : 0;
    const miles = getMiles(DIRECTLY_BEHIND, leader, follower);
    const approachMiles = getMiles(ON_APPROACH, leader, follower);

    const describeMinutes = (phase: string, value: number, note: string, radar = ''): Separation => ({
        phase,
        required: value ? `${value} MIN${radar}` : 'NONE',
        wake: value > 0,
        note: value ? note : 'No wake time. Runway separation still applies.',
    });
    const parallels = leader === 'E' ? 'Also for parallel runways less than 700 ft apart.' : 'Also for parallel runways less than 2,500 ft apart.';
    const pilotRequest = minutes ? '' : ' Not required if the pilot asks to deviate from it.';

    return [
        // Only here can radar replace the time.
        describeMinutes('DEPARTURE', minutes, `Minutes from the start of the takeoff roll, or miles on radar when it gets airborne. ${parallels}`, ` or ${miles} NM`),
        describeMinutes('DEPARTURE FROM AN INTERSECTION', intersectionMinutes, `After the one ahead has taken off.${pilotRequest}`),
        describeMinutes('OPPOSITE DIRECTION', oppositeMinutes, `After a departure or a low or missed approach.${pilotRequest}`),
        {
            phase: 'TERMINAL',
            required: `${Math.max(miles, TERMINAL_RADAR_NM)} NM`,
            wake: miles > 0,
            note: miles
                ? `Directly behind, within 2,500 ft and less than ${leader === 'E' ? '500' : '1,000'} ft below, or on an instrument approach.`
                : 'Radar minimum, no wake. 5 NM if 40 miles or more from a single radar, or with multiple sensors.',
        },
        {
            phase: 'FINAL, SAME RUNWAY',
            required: `${Math.max(approachMiles, TERMINAL_RADAR_NM)} NM`,
            wake: approachMiles > 0,
            note: approachMiles
                ? 'When the one ahead is over the threshold. Parallel runways less than 2,500 ft apart count as one.'
                : 'Radar minimum, no wake. 2.5 NM within 10 NM of the runway where authorized.',
        },
    ];
}

const getEnRouteSeparation = (leader: Aircraft, follower: Aircraft): Separation => {
    const [ahead, behind] = [leader, follower].map(({weight}) => weight.replace('+', ''));
    const isB757 = leader.designator === 'B752' || leader.designator === 'B753';
    const notes: string[] = [];
    let miles = 0;

    if (ahead === 'SUPER') {
        miles = 5;
        const slowMiles = {HEAVY: 6, LARGE: 7, SMALL: 8}[behind];
        if (slowMiles) notes.push(`${slowMiles} NM if the one ahead is at or below FL240 and slower than 250 kt.`);
    } else if (ahead === 'HEAVY') {
        miles = {HEAVY: 4, LARGE: 5, SMALL: 5}[behind] ?? 0;
    } else if (isB757 && behind === 'SMALL') {
        miles = 4;
    }

    // The wake minimum only matters on its own where less than 5 miles is allowed.
    if (miles && miles < EN_ROUTE_RADAR_NM) notes.push(`${miles} NM for wake where 3 NM radar separation is allowed.`);
    if (!miles) notes.push('Radar minimum, no wake. 3 NM at or below FL230 in approved areas.');

    const landingMiles = behind !== 'SMALL' ? 0 : ahead === 'HEAVY' ? 6 : ahead === 'LARGE' ? 4 : 0;
    if (landingMiles) notes.push(`Landing on the same runway: ${landingMiles} NM when the one ahead is over the threshold.`);

    return {
        phase: 'EN ROUTE',
        required: `${Math.max(miles, EN_ROUTE_RADAR_NM)} NM`,
        wake: miles >= EN_ROUTE_RADAR_NM,
        note: notes.join(' '),
    };
}

/** Paragraphs 3-9-6 and 3-10-3: what has to be true on the runway, besides wake turbulence. */
const getRunwaySeparations = ({srs: leader}: Aircraft, {srs: follower, aircraftClass}: Aircraft): Separation[] => {
    const hasCategoryThree = leader === 'III' || follower === 'III';
    const feet = hasCategoryThree ? '6,000 FT' : follower === 'II' ? '4,500 FT' : '3,000 FT';
    const visual = aircraftClass === 'Helicopter' || aircraftClass === 'Powered-lift' ? ' Visual separation may be used instead.' : '';

    return [
        {
            phase: 'RUNWAY, DEPARTURE BEHIND DEPARTURE',
            required: feet,
            wake: false,
            note: `The one ahead is airborne and this far away, or has crossed the runway end or turned, before the takeoff roll.${visual}`,
        },
        {
            phase: 'RUNWAY, ARRIVAL BEHIND DEPARTURE',
            required: feet,
            wake: false,
            note: `The one ahead is airborne and this far from the threshold, or has crossed the runway end, before the other one crosses the threshold.${visual}`,
        },
        {
            phase: 'RUNWAY, ARRIVAL BEHIND ARRIVAL',
            required: hasCategoryThree ? 'CLEAR' : feet,
            wake: false,
            note: hasCategoryThree
                ? 'The one ahead is clear of the runway before the other one crosses the threshold.'
                : 'The one ahead has landed and is this far from the threshold, between sunrise and sunset. Otherwise it is clear of the runway.',
        },
    ];
}

/** The minimum separation for one aircraft behind another, without the phases that need a category the aircraft lack. */
export const getSeparations = (follower: Aircraft, leader: Aircraft): Separation[] => [
    ...(leader.cwt && follower.cwt ? getWakeSeparations(leader, follower) : []),
    ...(leader.weight && follower.weight ? [getEnRouteSeparation(leader, follower)] : []),
    ...(leader.srs && follower.srs ? getRunwaySeparations(leader, follower) : []),
];
