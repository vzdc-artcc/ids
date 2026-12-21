import type {VnasFeed, VnasPosition} from "@/types";

// The same numbers as the facilities in the VATSIM data feed.
const LEVELS: Record<string, number> = {
    FSS: 1,
    DEL: 2,
    GND: 3,
    RMP: 3,
    TWR: 4,
    DEP: 5,
    APP: 5,
    CTR: 6,
};

const RADAR_LEVEL = 5;

/** vNAS has Potomac as one facility (PCT), while the IDS has one for each area (PCT-CHP). */
export const getVnasFacilityId = (facilityId: string) => facilityId.split('-')[0];

/** 0 for positions that do not talk to pilots, such as TMU. */
export const getPositionLevel = ({defaultCallsign}: VnasPosition) => LEVELS[defaultCallsign.slice(-3)] ?? 0;

export const isRadarPosition = (position: VnasPosition) => getPositionLevel(position) >= RADAR_LEVEL;

export const isLocalPosition = (position: VnasPosition) => getPositionLevel(position) > 0 && !isRadarPosition(position);

export const formatFrequency = ({frequency}: VnasPosition) => (frequency / 1_000_000).toFixed(3);

export const getPositionKey = ({cid, facilityId, defaultCallsign, name}: VnasPosition) =>
    `${cid}-${facilityId}-${defaultCallsign}-${name}`;

export const findPositions = (feed: VnasFeed | undefined, matches: (position: VnasPosition) => boolean) =>
    (feed?.positions || [])
        .filter(matches)
        .sort((a, b) => getPositionLevel(a) - getPositionLevel(b) || a.name.localeCompare(b.name));

/** An IDS radar facility. Potomac has several of them in the one facility of vNAS. */
export type RadarArea = {
    id: string,
    sectors: { identifier: string, frequency: string }[],
}

/** Enroute sectors are known by their number: "Gordonsville 32" is sector 32. */
export const getSectorNumber = ({name}: VnasPosition) => name.match(/ (\d+)$/)?.[1];

/** The area of a position, or its whole facility if the facility has no areas or the IDS does not know the sector. */
const findAreaId = (position: VnasPosition, areas: RadarArea[]) => {
    const findBySector = (matches: (sector: RadarArea['sectors'][number]) => boolean) =>
        areas.find(({id, sectors}) => id.startsWith(`${position.facilityId}-`) && sectors.some(matches))?.id;

    // "MULRR [Comb]" is the sector MULRR. The frequency finds sectors that have another name in the IDS.
    return findBySector(({identifier}) => identifier === position.name.replace(/ \[.*]$/, ''))
        ?? findBySector(({frequency}) => frequency === formatFrequency(position))
        ?? position.facilityId;
}

/** Sorts positions into the areas, in the order of the areas. The group of a whole facility comes after its areas. */
export const groupByArea = (positions: VnasPosition[], areas: RadarArea[]) => {
    const areaIds = areas.map(({id}) => id);
    const ids = [...new Set(areaIds.map(getVnasFacilityId))].flatMap((facilityId) =>
        [...areaIds.filter((id) => id.startsWith(`${facilityId}-`)), facilityId]);

    return ids.map((id) => ({
        id,
        positions: positions
            .filter((position) => findAreaId(position, areas) === id)
            .sort((a, b) => Number(getSectorNumber(a) ?? 0) - Number(getSectorNumber(b) ?? 0)),
    }));
}

/**
 * Who has the sectors of an area that nobody is logged in to, and which of its sectors nobody has. Undefined if vNAS
 * does not tell.
 */
export const getAreaCoverage = ({id, sectors}: RadarArea, positions: VnasPosition[]) => {
    const facilityPositions = positions.filter(({facilityId}) => facilityId === getVnasFacilityId(id));
    if (facilityPositions.some(({covers}) => !covers)) return undefined;

    const names = sectors.map(({identifier}) => identifier);

    return {
        coveredBy: facilityPositions.filter(({covers}) => covers?.some((name) => names.includes(name))),
        closed: names.filter((name) => !facilityPositions.some(({covers}) => covers?.includes(name))),
    };
}
