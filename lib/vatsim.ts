import type {AtisUpdate, VatsimFeed} from "@/types";

// How long an ATIS pushed by vATIS is preferred over the one in the VATSIM data feed.
const VATIS_FRESH_MS = 10 * 60 * 1000;
// How long the feed may miss an ATIS that vATIS pushed. The feed is up to half a minute old when it arrives, so the first
// ones after a push do not have the ATIS yet.
const FEED_CATCH_UP_MS = 90 * 1000;
// How long the feed may still list an ATIS that vATIS closed. Not longer, because vATIS also says so when a controller fails
// to connect an ATIS that another one has online.
const FEED_CLOSE_MS = 60 * 1000;

const ATIS_TYPES = ['combined', 'departure', 'arrival'] as const;

export type AtisType = typeof ATIS_TYPES[number];

export type AtisSet = Partial<Record<AtisType, AtisUpdate>>;

/** vATIS sends an update without a letter when an ATIS disconnects. */
const isClosed = ({atis}: PushedAtis) => !atis.atisLetter;

/** An ATIS received directly from vATIS. Ages are counted in feed timestamps, so the clock of the computer doesn't matter. */
export type PushedAtis = {
    atis: AtisUpdate,
    /** The timestamp of the feed that was current when it arrived. */
    receivedDuring?: string,
    /** That feed had the same letter already, e.g. when an ATIS restarts. Then the feed can't confirm that it is online. */
    alreadyListed?: boolean,
    /** A newer feed had it too, so when it disappears from the feed, it is offline. */
    confirmed?: boolean,
}

/** By airport. */
export type PushedAtisMap = Record<string, Partial<Record<AtisType, PushedAtis>>>;

export type AtisState = {
    feed?: VatsimFeed,
    pushed: PushedAtisMap,
}

const getFeedAtis = (feed: VatsimFeed, icao: string): AtisSet => {
    const result: AtisSet = {};

    for (const atis of feed.atis.filter((a) => a.callsign.startsWith(icao))) {
        const atisType = atis.callsign.includes('_D_') ? 'departure' : atis.callsign.includes('_A_') ? 'arrival' : 'combined';
        result[atisType] = {
            atisLetter: atis.atis_code || atis.text_atis?.[0]?.match(/ATIS INFO ([A-Z])/i)?.[1] || '-',
            airportConditions: atis.text_atis?.join(' ') || 'N/A',
            notams: 'N/A',
        } as AtisUpdate;
    }

    return result;
}

const isAtisType = (type: string): type is AtisType => (ATIS_TYPES as readonly string[]).includes(type);

/** Adds an ATIS that vATIS pushed. `receivedDuring` is only known for one that arrived before this page was open. */
export const addPushedAtis = ({feed, pushed}: AtisState, icao: string, atis: AtisUpdate, receivedDuring?: string): AtisState => {
    if (!isAtisType(atis?.atisType)) return {feed, pushed};

    // Sent again after a reconnect: keep what is known about it.
    const current = pushed[icao]?.[atis.atisType];
    if (receivedDuring && current?.receivedDuring === receivedDuring && current.atis.atisLetter === atis.atisLetter) return {feed, pushed};

    const entry: PushedAtis = {
        atis,
        receivedDuring: receivedDuring ?? feed?.general.update_timestamp,
        alreadyListed: !!feed && getFeedAtis(feed, icao)[atis.atisType]?.atisLetter === atis.atisLetter,
    };
    return {feed, pushed: {...pushed, [icao]: {...pushed[icao], [atis.atisType]: entry}}};
}

/** Returns the pushed ATIS after a new feed, or undefined if the feed counts from now on. */
const compareWithFeed = (entry: PushedAtis, listed: AtisUpdate | undefined, timestamp: string): PushedAtis | undefined => {
    if (!entry.receivedDuring) return {...entry, receivedDuring: timestamp};

    const age = new Date(timestamp).getTime() - new Date(entry.receivedDuring).getTime();
    // Even if this feed doesn't list it, a later one can still be from before it closed.
    if (isClosed(entry)) return age <= FEED_CLOSE_MS ? entry : undefined;
    if (listed) {
        if (age >= VATIS_FRESH_MS) return undefined;
        const confirmed = entry.confirmed || (age > 0 && !entry.alreadyListed && listed.atisLetter === entry.atis.atisLetter);
        return {...entry, confirmed};
    }
    return entry.confirmed || age > FEED_CATCH_UP_MS ? undefined : entry;
}

/** Takes a new feed, and drops every pushed ATIS that is offline or too old. */
export const applyFeed = ({pushed}: AtisState, feed: VatsimFeed): AtisState => {
    const result: PushedAtisMap = {};

    for (const [icao, entries] of Object.entries(pushed)) {
        const feedAtis = getFeedAtis(feed, icao);
        for (const atisType of ATIS_TYPES) {
            const entry = entries[atisType];
            const kept = entry && compareWithFeed(entry, feedAtis[atisType], feed.general.update_timestamp);
            if (kept) result[icao] = {...result[icao], [atisType]: kept};
        }
    }

    return {feed, pushed: result};
}

/**
 * Combines the VATSIM data feed with what vATIS pushed to us. Pushed data is more detailed and arrives sooner, so it
 * wins until applyFeed drops it. That includes that an ATIS was closed.
 */
export const resolveAtis = (icao: string, {feed, pushed}: AtisState): AtisSet => {
    const result: AtisSet = feed ? getFeedAtis(feed, icao) : {};

    for (const atisType of ATIS_TYPES) {
        const entry = pushed[icao]?.[atisType];
        if (!entry) continue;
        if (isClosed(entry)) delete result[atisType];
        else result[atisType] = entry.atis;
    }

    return result;
}
