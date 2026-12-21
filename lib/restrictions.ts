import type {
    DescendVia,
    FiledRoute,
    HandoffPath,
    SopAircraft,
    FlightOptions,
    HandoffRestriction,
    PathStep,
    SectorConfig,
    SopData,
    SopRow,
} from "@/types";

// Finds the handoffs of the ZDC SOP that an aircraft goes through. Every line of the restriction tables is one handoff
// between two sectors, so the lines that match a destination and a route form a chain.

/** The "for" column. */
type Destination = {
    /** Without the aircraft types, altitudes, and facilities. */
    label: string,
    airports: string[],
    /** For names that are not an airport, like "EWR SATS". */
    group?: string,
    aircraft?: SopAircraft[],
    minAltitude?: number,
    maxAltitude?: number,
    origin?: string,
    qualifier?: string,
}

/** One of the routings of the "routing" column. */
type Routing = {
    /** Fixes and airways. Empty if any route matches. */
    tokens: string[],
    except?: string,
    /** The facilities whose traffic it is for. */
    traffic: string[],
    condition?: string,
}

type Restriction = SopRow & {
    destination: Destination,
    routings: Routing[],
    /** The aircraft that at least one part of the restriction is for. Undefined if it is for all. */
    aircraft?: SopAircraft[],
}

export type SopIndex = {
    data: SopData,
    restrictions: Restriction[],
    destinations: string[],
    names: Record<string, string>,
    /** The position that has each sector. */
    positions: Record<SectorConfig, Record<string, string>>,
}

type Match = {
    restriction: Restriction,
    routing: Routing,
    score: number,
    /** The route matches as it was filed, and not only because of the fixes on its airways. */
    isFiled: boolean,
}

type Handoff = {
    from: string,
    to: string,
    matches: Match[],
    score: number,
    isFiled: boolean,
    traffic?: string,
    condition?: string,
    isFromOrigin: boolean,
}

const AIRCRAFT: Record<string, SopAircraft[]> = {
    J: ['jet'],
    JET: ['jet'],
    P: ['tp', 'pn'],
    PROP: ['tp', 'pn'],
    TP: ['tp'],
    PN: ['pn'],
    'PN/TP': ['pn', 'tp'],
    'TP/PROP': ['tp', 'pn'],
};

const POTOMAC_AREAS = ['CHP', 'JRV', 'MTV', 'SHD'];

// When several tables have the same handoff, the one of the sector that gives it is shown.
const TABLES = ['G', 'R', 'X'];

const unique = <T>(values: T[]) => [...new Set(values)];

const clean = (text: string) => text.toUpperCase().replace(/\s+/g, ' ').trim();

export const isSector = (id: string) => /^\d{2}$/.test(id);

const getAirportId = (airport: string) => /^[A-Z]{3}$/.test(airport) ? `K${airport}` : airport;

const parseDestination = (text: string): Destination => {
    const result: Destination = {label: '', airports: []};

    // "[170-]", "[190-230]" and "[250+]" are altitudes, and "(JRV)" is where the traffic comes from.
    const words = clean(text)
        .replace(/\[([^\]]*)]/g, (_, note: string) => {
            const altitudes = note.match(/^(\d{2,3})(?:-(\d{2,3})?|\+)$/);
            if (altitudes) {
                const isMaximum = note.endsWith('-');
                result.minAltitude = isMaximum ? undefined : Number(altitudes[1]);
                result.maxAltitude = isMaximum ? Number(altitudes[1]) : altitudes[2] ? Number(altitudes[2]) : undefined;
            }
            return '';
        })
        .replace(/\(([^)]*)\)/g, (_, origin: string) => {
            result.origin = origin.trim();
            return '';
        })
        .trim()
        .split(' ');

    while (words.length > 1) {
        const last = words[words.length - 1];
        if (AIRCRAFT[last]) {
            result.aircraft = [...(result.aircraft || []), ...AIRCRAFT[last]];
        } else if (last !== 'O/F') {
            break;
        }
        words.pop();
    }

    // "ISP E" and "ISP N" are for one airport.
    if (words.length === 2 && /^[A-Z0-9]{3,4} [NESW]$/.test(words.join(' '))) words.pop();

    result.label = words.join(' ');
    if (words.length === 1) {
        result.airports = result.label.split('/')
            .map((airport) => airport.replace(/\+$/, ''))
            .filter((airport) => /^[A-Z0-9]{3,4}$/.test(airport))
            .map(getAirportId);
    }
    if (result.airports.length === 0) result.group = result.label;
    if (result.group || result.label !== clean(text)) result.qualifier = clean(text);

    return result;
}

/** `facilities` tells a facility in brackets, "[ZTL] LORAA", from a fix that not every route has, "OTT [JAYBO] SIE". */
const parseRoutings = (text: string, facilities: string[]): Routing[] => {
    // "(ANY)", "(DIRECT)", "(ANY EXCEPT VIA GSO)"
    const special = clean(text).match(/^\((.*)\)$/);
    if (special) return [{tokens: [], traffic: [], except: special[1].match(/^ANY EXCEPT VIA (\S+)$/)?.[1]}];

    // " / " is between separate routings, except in brackets.
    const routings = clean(text).replace(/\[[^\]]*]/g, (note) => note.replaceAll(' / ', '/')).split(' / ').flatMap((part) => {
        let alternatives: string[][] = [[]];
        const traffic: string[] = [];
        const conditions: string[] = [];
        const addEither = (tokens: string[]) => {
            alternatives = alternatives.flatMap((alternative) => tokens.map((token) => [...alternative, token]));
        };

        for (const token of part.match(/\[[^\]]*]|\S+/g) || []) {
            if (!token.startsWith('[')) {
                addEither(token.split('/').filter(Boolean));
                continue;
            }
            const note = token.slice(1, -1);
            if (note === 'ANY' || note === 'ALL TRANSITIONS' || /^[NSEW] OF /.test(note)) continue;
            if (note.includes(' ')) {
                conditions.push(note);
            } else if (note.includes('/')) {
                addEither(note.split('/'));
            } else if (facilities.includes(note)) {
                traffic.push(note);
            } else {
                alternatives = alternatives.flatMap((alternative) => [alternative, [...alternative, note]]);
            }
        }

        return alternatives.map((tokens): Routing => ({tokens, traffic, condition: conditions.join('; ') || undefined}));
    });

    // A condition is printed once, but is for all routings of the line.
    const condition = routings.find((routing) => routing.condition)?.condition;
    return routings.map((routing) => ({...routing, condition}));
}

/** "J: BUBBI @ 150" and "AOB FL230 DSDG 210 (J)" are only for jets. Other parts of the same line can be for all aircraft. */
const parseRestrictionAircraft = (text: string) => {
    const parts = clean(text).split(/,\s*(?![^()]*\))/).filter(Boolean).map((part) => {
        const match = part.match(/\((J|P)\)$/) ?? part.match(/^(J|P):/);
        return match && AIRCRAFT[match[1]];
    });

    return parts.every((aircraft) => aircraft !== null) ? parts.flat() : undefined;
}

export const indexSop = (data: SopData): SopIndex => {
    // The SOP has a few lines where a sector receives from itself.
    const facilities = [...Object.keys(data.facilities), 'PCT'];
    const restrictions = data.rows.filter(({from, to}) => from !== to).map((row): Restriction => ({
        ...row,
        destination: parseDestination(row.for),
        routings: parseRoutings(row.routing, facilities),
        aircraft: parseRestrictionAircraft(row.restriction),
    }));

    const getPositions = (config: SectorConfig) => Object.fromEntries(Object.entries(data.configs[config])
        .flatMap(([position, sectors]) => sectors.map((sector) => [sector, position])));

    return {
        data,
        restrictions,
        destinations: unique(restrictions.flatMap(({destination: {airports, group}}) => group ? [group] : airports)).sort(),
        names: {...data.facilities, ...Object.fromEntries(data.sectors.map(({id, name}) => [id, name]))},
        positions: {
            full: getPositions('full'),
            '3way': getPositions('3way'),
            '2way': getPositions('2way'),
            single: getPositions('single'),
        },
    };
}

/** "#" is any number of a STAR: "PHLBO#" matches "PHLBO3". */
const matchesToken = (pattern: string, token: string) => pattern === token
    || (pattern.endsWith('#') && token.startsWith(pattern.slice(0, -1)) && /^(\d[A-Z]?|#)$/.test(token.slice(pattern.length - 1)));

/**
 * The fixes and airways of a filed route, without speeds and altitudes such as "SIE/N0450F350", and the "+" of amended
 * routes. Empty for "DCT", which is still a route that "(DIRECT)" and "(ANY)" match.
 */
export const parseFiledRoute = (route: string) => clean(route)
    .split(/[\s.]+/)
    .map((token) => token.replace(/\/.*$/, '').replaceAll('+', ''))
    .filter((token) => token && token !== 'DCT');

/** If there is an airway between two fixes, which can cross other fixes. */
export const hasAirway = (filed: string[]) => filed.slice(1, -1).some((token) => /^[JVQT]\d{1,3}$/.test(token));

/** Adds the fixes that are crossed on airways, from all of the fixes on the route. */
export const addCrossedFixes = (filed: string[], fixes: string[]): FiledRoute => {
    let position = 0;

    const flown = filed.flatMap((token, i) => {
        const entry = fixes.indexOf(filed[i - 1], position);
        const exit = entry === -1 ? -1 : fixes.indexOf(filed[i + 1], entry + 1);
        if (exit === -1 || !hasAirway(filed.slice(i - 1, i + 2))) return [token];

        position = exit;
        return [token, ...fixes.slice(entry + 1, exit).flatMap((fix) => [fix, token])];
    });

    return {filed, flown};
}

/** If the tokens are in the route one after the other, from this position. */
const matchesFrom = (tokens: string[], route: string[], start: number) => {
    let position = start;

    return tokens.every((token, i) => {
        // Stay on the airway until the next fix of the routing.
        while (i > 0 && route[position - 1] === tokens[i - 1] && route[position + 1] === tokens[i - 1]
        && !matchesToken(token, route[position])) position += 2;

        return position < route.length && matchesToken(token, route[position++]);
    });
}

/** How many fixes and airways match. Zero if the route does not match. */
const scoreRouting = ({tokens, except}: Routing, route: string[], loose: boolean) => {
    // Less than any routing that names a fix.
    if (tokens.length === 0) return except && route.includes(except) ? 0 : 0.5;

    if (loose) {
        let matched = 0;
        for (const token of route) {
            if (matched < tokens.length && matchesToken(tokens[matched], token)) matched++;
        }
        return matched === tokens.length ? tokens.length : 0;
    }

    return route.some((_, start) => matchesFrom(tokens, route, start)) ? tokens.length : 0;
}

const isSameSource = (a: string, b: string) => a === b
    || (a === 'PCT' && POTOMAC_AREAS.includes(b))
    || (b === 'PCT' && POTOMAC_AREAS.includes(a));

const isForDestination = ({label, group, airports}: Destination, query: string) =>
    label === query || group === query || airports.includes(getAirportId(query));

const isForAircraft = (restriction: Restriction, aircraft?: SopAircraft) =>
    !aircraft || [restriction.destination.aircraft, restriction.aircraft].every((types) => !types || types.includes(aircraft));

/** "5" is sector 05. */
const normalizeOptions = (input: FlightOptions): FlightOptions => {
    const origin = clean(input.origin);
    return {...input, destination: clean(input.destination), origin: /^\d$/.test(origin) ? `0${origin}` : origin};
}

/** If the restriction is for the type, altitude, and origin of the flight, whatever its destination. */
const isForTraffic = (restriction: Restriction, {aircraft, origin, altitude}: FlightOptions) => {
    const {destination} = restriction;

    return isForAircraft(restriction, aircraft)
        && (!altitude || (altitude >= (destination.minAltitude ?? 0) && altitude <= (destination.maxAltitude ?? Infinity)))
        && (!origin || !destination.origin || isSameSource(destination.origin, origin));
}

const isForFlight = (restriction: Restriction, options: FlightOptions) =>
    isForDestination(restriction.destination, options.destination) && isForTraffic(restriction, options);

/**
 * The groups of airports of the SOP, like "EWR SATS" or "ACY+" (ACY and its satellites), that an airport it does not name
 * may belong to: KTEB is one of the "EWR SATS". The route tells: a routing only counts if it ends where the route ends,
 * usually with the STAR, so that a route that only passes through does not count. Of those, the routings with the most
 * fixes win. Empty if the SOP names the airport, or if no group fits. More than one if the route does not tell them apart.
 */
export const findGroupDestinations = (sop: SopIndex, input: FlightOptions): string[] => {
    const options = normalizeOptions(input);
    const query = options.destination;
    if (!/^[A-Z0-9]{3,4}$/.test(query) || sop.restrictions.some(({destination}) => isForDestination(destination, query))) return [];

    // Some routes end with the airport itself.
    const airport = getAirportId(query);
    const ids = [query, airport, airport.replace(/^K(?=[A-Z]{3}$)/, '')];
    const last = options.route.filed.filter((token) => !ids.includes(token)).at(-1);
    if (!last) return [];

    const scores = new Map<string, number>();
    for (const restriction of sop.restrictions) {
        const {label, group} = restriction.destination;
        if (restriction.table === 'C' || !(group || label.endsWith('+')) || !isForTraffic(restriction, options)) continue;

        for (const routing of restriction.routings) {
            const {tokens, traffic} = routing;
            if (tokens.length === 0 || !matchesToken(tokens[tokens.length - 1], last)) continue;
            if (options.origin && traffic.length > 0 && !traffic.some((facility) => isSameSource(facility, options.origin))) continue;
            const score = scoreRouting(routing, options.route.flown, options.loose);
            if (score > (scores.get(label) ?? 0)) scores.set(label, score);
        }
    }

    const best = Math.max(0, ...scores.values());
    return [...scores].filter(([, score]) => score === best).map(([label]) => label).sort();
}

const getRoutingMatch = (restriction: Restriction, {filed, flown}: FiledRoute, {origin, loose}: FlightOptions) =>
    restriction.routings
        .filter(({traffic}) => !origin || traffic.length === 0 || traffic.some((facility) => isSameSource(facility, origin)))
        .map((routing): Match => {
            const score = scoreRouting(routing, flown, loose);
            return {restriction, routing, score, isFiled: score > 0 && scoreRouting(routing, filed, loose) === score};
        })
        .reduce<Match | undefined>((best, match) => match.score > (best?.score ?? 0) ? match : best, undefined);

const findHandoffs = (sop: SopIndex, route: FiledRoute, options: FlightOptions): Handoff[] => {
    const groups = new Map<string, Match[]>();

    for (const restriction of sop.restrictions) {
        if (restriction.table === 'C' || !isForFlight(restriction, options)) continue;
        const match = getRoutingMatch(restriction, route, options);
        if (!match) continue;
        const key = `${restriction.from}>${restriction.to}`;
        groups.set(key, [...(groups.get(key) || []), match]);
    }

    return [...groups.values()].map((group) => {
        const table = TABLES.find((name) => group.some(({restriction}) => restriction.table === name));
        const matches = group
            .filter(({restriction}) => restriction.table === table)
            .filter(({restriction}, i, all) =>
                all.findIndex((other) => clean(other.restriction.restriction) === clean(restriction.restriction)) === i);
        const {from, to} = matches[0].restriction;
        const traffic = matches.map(({routing, restriction}) => routing.traffic[0] || restriction.destination.origin).find(Boolean);

        return {
            from,
            to,
            matches,
            score: Math.max(...matches.map(({score}) => score)),
            isFiled: matches.some(({isFiled}) => isFiled),
            traffic,
            condition: matches.every(({routing}) => routing.condition) ? matches[0].routing.condition : undefined,
            isFromOrigin: !!options.origin && (from === options.origin || (!!traffic && isSameSource(traffic, options.origin))),
        };
    });
}

/**
 * Of the handoffs that compete for one sector, keeps those with the most specific routing. Real ties all stay. What
 * matches only because of the fixes on an airway does not replace what matches the route as it was filed.
 */
const keepBest = (handoffs: Handoff[], side: 'from' | 'to') => unique(handoffs.map((handoff) => handoff[side])).flatMap((id) => {
    const group = handoffs.filter((handoff) => handoff[side] === id);
    const fromOrigin = group.filter(({isFromOrigin}) => isFromOrigin);
    const candidates = fromOrigin.length > 0 ? fromOrigin : group;
    const best = Math.max(...candidates.map(({score}) => score));
    const bestFiled = Math.max(...candidates.filter(({isFiled}) => isFiled).map(({score}) => score));
    return candidates.filter(({score, isFiled}) => score === best || (isFiled && score === bestFiled));
});

/** The sectors in the order that the aircraft goes through them. A path is followed to its end before another one starts. */
const sortSectors = (handoffs: Handoff[]) => {
    const sectors = unique(handoffs.flatMap(({from, to}) => [from, to]));
    const sorted: string[] = [];
    const isReady = (sector: string) => !sorted.includes(sector)
        && handoffs.every(({from, to}) => to !== sector || sorted.includes(from));
    const queue = sectors.filter(isReady);

    while (queue.length > 0) {
        const sector = queue.shift()!;
        sorted.push(sector);
        queue.unshift(...unique(handoffs.filter(({from}) => from === sector).map(({to}) => to)).filter(isReady));
    }

    // Sectors that hand off to each other in a circle.
    return [...sorted, ...sectors.filter((sector) => !sorted.includes(sector))];
}

/**
 * The bottom altitude and join-by fix of a STAR, for the handoff from a sector. Where the SOP has one for each transition,
 * the sector tells which (restrictions/sop_extract.py works it out), and otherwise the transition of the route does.
 * `airports` are those of the row, so that a satellite of "RDU+" gets those of KRDU.
 */
const findDescendVia = (sop: SopIndex, airports: string[], route: string[], from: string): DescendVia[] => {
    const forStar = getDescendViaRows(sop, airports, route);
    const forSector = forStar.filter(({sectors}) => sectors?.includes(from));

    return forSector.length > 0 ? forSector : forStar.filter((row) => isForFiledTransition(row, route));
}

/** "D/V", also with more text, like "D/V, AOB 240". */
const isDescendVia = (restriction: string) => /(^|[\s,;])D\/V([\s,;]|$)/.test(clean(restriction));

const getDescendViaRows = (sop: SopIndex, airports: string[], route: string[]) => sop.data.descendVia
    .filter(({airport, star}) => airports.includes(airport) && route.some((token) => matchesToken(star, token)));

const isForFiledTransition = ({via}: DescendVia, route: string[]) => !via || via.split('/').some((fix) => route.includes(fix));

/** The airports of a row, or the destination for a row that is for a group without them. */
const getRowAirports = ({destination: {airports}}: Restriction, destination: string) =>
    airports.length > 0 ? airports : [getAirportId(destination)];

/**
 * Of the D/V handoffs of a STAR with a join-by fix for each transition, keeps those from the sectors that hand off the
 * transition that was filed: "MGW GIBBZ6" only comes from 05. Keeps all of them if the route names no transition, or
 * if none would be left. "Arriving from" wins over the route, because the aircraft may not be on it.
 */
const keepFiledTransition = (sop: SopIndex, handoffs: Handoff[], destination: string, route: string[]) => {
    const isDescendViaHandoff = ({matches}: Handoff) => matches.every(({restriction}) => isDescendVia(restriction.restriction));
    const isFromFiledTransition = (handoff: Handoff) => {
        if (handoff.isFromOrigin) return true;
        const rows = getDescendViaRows(sop, getRowAirports(handoff.matches[0].restriction, destination), route)
            .filter((row) => row.via && row.sectors && isForFiledTransition(row, route));
        return rows.length === 0 || rows.some(({sectors}) => sectors!.includes(handoff.from));
    };

    return handoffs.filter((handoff) => !isDescendViaHandoff(handoff) || isFromFiledTransition(handoff)
        || !handoffs.some((other) => other.to === handoff.to && isDescendViaHandoff(other) && isFromFiledTransition(other)));
}

/** The position that works a sector. Facilities outside of ZDC stay as they are. */
const getPosition = (sop: SopIndex, config: SectorConfig, id: string) => sop.positions[config][id] ?? id;

/** The sectors of a position that has more than one. */
export const getCombinedSectors = (sop: SopIndex, config: SectorConfig, position: string) => {
    const sectors = sop.data.configs[config][position] || [];
    return sectors.length > 1 ? sectors : [];
}

/** The position that works the airspace of an approach control while it is closed. */
export const getAssumingPosition = (sop: SopIndex, config: SectorConfig, facility: string) => {
    const key = POTOMAC_AREAS.includes(facility) ? 'PCT' : facility.replace(/z$/, '');
    const {full, ...assumed} = sop.data.terminalAssumed;
    const sector = assumed[config]?.[key] ?? full[key];
    return sector && getPosition(sop, config, sector);
}

/**
 * The routes that the SOP has for a destination, without those that are part of a longer one. The longest come first.
 * If it has none because the restrictions are for any route, this is what it has instead, like "(ANY)" or "(DIRECT)".
 */
export const getPublishedRoutes = (sop: SopIndex, destination: string, aircraft?: SopAircraft) => {
    const query = clean(destination);
    const restrictions = sop.restrictions
        .filter((restriction) => isForDestination(restriction.destination, query) && isForAircraft(restriction, aircraft));
    const routings = restrictions.flatMap((restriction) => restriction.routings).filter(({tokens}) => tokens.length > 0);
    if (routings.length === 0) return unique(restrictions.map(({routing}) => clean(routing)));

    return unique(routings
        .filter((routing) => !routings.some(({tokens}) =>
            tokens.length > routing.tokens.length && scoreRouting(routing, tokens, false) > 0))
        .sort((a, b) => b.tokens.length - a.tokens.length)
        .map(({tokens}) => tokens.join(' ')));
}

/** The positions in `a` of the longest run of tokens, with gaps, that `b` has in the same order. */
const findShared = (a: string[], b: string[]): number[] => {
    // The result for the tokens of `a` from i and the tokens of `b` from j.
    const shared: number[][][] = Array.from({length: a.length + 1}, () => Array.from({length: b.length + 1}, () => []));

    for (let i = a.length - 1; i >= 0; i--) {
        for (let j = b.length - 1; j >= 0; j--) {
            const [skipA, skipB] = [shared[i + 1][j], shared[i][j + 1]];
            shared[i][j] = a[i] === b[j] ? [i, ...shared[i + 1][j + 1]] : skipA.length >= skipB.length ? skipA : skipB;
        }
    }

    return shared[0][0];
}

/** Splits every route into its tokens, and tells which ones set it apart from similar routes. */
export const compareRoutes = (routes: string[]) => {
    const all = routes.map((route) => route.split(' '));

    return all.map((tokens, index) => {
        const shared = all.filter((_, i) => i !== index).map((other) => findShared(tokens, other));
        const most = Math.max(0, ...shared.map(({length}) => length));
        // The closest ones, and all that have more than half of it.
        const similar = shared.filter(({length}) => length > 0 && (length === most || length > tokens.length / 2));

        return {
            route: routes[index],
            tokens: tokens.map((token, i) => ({token, isDifferent: similar.some((positions) => !positions.includes(i))})),
        };
    });
}

/** If a filed route has this published route in it, like "DORRN CAVLR#" in "GVE DORRN CAVLR4". */
export const matchesPublishedRoute = (published: string, {flown}: FiledRoute, loose: boolean) =>
    parseRoutings(published, []).some((routing) => scoreRouting(routing, flown, loose) > 0);

export const findHandoffPath = (sop: SopIndex, input: FlightOptions): HandoffPath => {
    const options = normalizeOptions(input);
    const {config, destination, route} = options;
    if (!destination) return {steps: [], conditional: []};

    const getPositionOf = (id: string) => getPosition(sop, config, id);

    const describe = ({restriction: row}: Match): HandoffRestriction => ({
        text: row.restriction,
        qualifier: row.destination.qualifier === destination ? undefined : row.destination.qualifier,
        descendVia: isDescendVia(row.restriction)
            ? findDescendVia(sop, getRowAirports(row, destination), route.flown, row.from)
            : [],
    });

    // The tables of a configuration have the handoffs between its positions.
    const configMatches = config === 'full' ? [] : sop.restrictions
        .filter((restriction) => restriction.table === 'C' && restriction.config === config && isForFlight(restriction, options))
        .flatMap((restriction) => getRoutingMatch(restriction, route, options) ?? []);

    const getRestrictions = ({from, to, matches}: Handoff) => {
        const forPosition = configMatches.filter(({restriction}) => restriction.from === getPositionOf(from) && restriction.to === to);
        // They do not tell which sector of the position has the aircraft, but the table of the sector does.
        const forSector = forPosition.filter(({restriction}) =>
            matches.some((match) => clean(match.restriction.restriction) === clean(restriction.restriction)));
        return [forSector, forPosition, matches].find((list) => list.length > 0)!.map(describe);
    };

    const all = findHandoffs(sop, route, options);
    const handoffs = keepBest(keepBest(
        keepFiledTransition(sop, all.filter(({condition}) => !condition), destination, route.flown), 'to'), 'from');

    const steps: PathStep[] = [];
    const visited: string[] = [];
    let current: string | undefined;

    const stopAt = (positions: string[], arrival: boolean) => {
        steps.push({type: 'stop', positions, arrival});
        visited.push(...positions);
    };

    for (const sector of sortSectors(handoffs)) {
        const arriving = handoffs.filter(({to}) => to === sector);
        if (arriving.length === 0) continue;

        const to = getPositionOf(sector);
        const from = unique(arriving.map((handoff) => getPositionOf(handoff.from)));
        const isInsidePosition = from.every((position) => position === to);
        if (isInsidePosition && current === to) continue;

        if (!current || !from.includes(current)) {
            // A path ends where it leaves ZDC, so what follows is another path.
            if (current) {
                const isOtherPath = !isSector(current) || from.some((position) => visited.includes(position));
                steps.push({type: isOtherPath ? 'or' : 'gap'});
            }
            stopAt(from, false);
        }
        if (!isInsidePosition) {
            steps.push({
                type: 'handoff',
                handoffs: arriving.map((handoff) => ({
                    from: handoff.from,
                    traffic: handoff.traffic,
                    samePosition: getPositionOf(handoff.from) === to,
                    restrictions: getRestrictions(handoff),
                })),
            });
            stopAt([to], true);
        }
        current = to;
    }

    return {
        steps,
        conditional: all.flatMap(({condition, from, to, matches}) => condition ? [{
            condition,
            from: getPositionOf(from),
            to,
            restrictions: matches.map(describe),
        }] : []),
    };
}
