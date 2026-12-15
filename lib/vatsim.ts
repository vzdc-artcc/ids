import type {AtisUpdate, VatsimController, VatsimFeed} from "@/types";

// How long an ATIS pushed by vATIS is preferred over the one in the VATSIM data feed.
const VATIS_FRESH_MS = 10 * 60 * 1000;

const ATIS_TYPES = ['combined', 'departure', 'arrival'] as const;

export type AtisType = typeof ATIS_TYPES[number];

export type AtisSet = Partial<Record<AtisType, AtisUpdate>>;

/** An ATIS received directly from vATIS, with the timestamp of the feed that was current when it arrived. */
export type PushedAtis = {
    atis: AtisUpdate,
    receivedDuring?: string,
}

export const findControllers = (feed: VatsimFeed | undefined, matches: (controller: VatsimController) => boolean) =>
    (feed?.controllers || [])
        .filter(matches)
        .sort((a, b) => a.facility - b.facility || a.callsign.localeCompare(b.callsign));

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

/**
 * Combines the VATSIM data feed with what vATIS pushed to us. Pushed data is more detailed and arrives sooner, so it
 * wins while it is fresh, but an airport that has no ATIS in a newer feed is offline. Without a feed (training mode),
 * only pushed data counts.
 */
export const resolveAtis = (icao: string, feed: VatsimFeed | undefined, pushed: Partial<Record<AtisType, PushedAtis>>): AtisSet => {
    const feedAtis = feed ? getFeedAtis(feed, icao) : {};
    const online = Object.keys(feedAtis).length > 0;
    const result: AtisSet = {...feedAtis};

    for (const atisType of ATIS_TYPES) {
        const entry = pushed[atisType];
        if (!entry) continue;

        const newerThanFeed = !feed || entry.receivedDuring === feed.general.update_timestamp;
        const fresh = !!feed && !!entry.atis.timestamp
            && new Date(feed.general.update_timestamp).getTime() - new Date(entry.atis.timestamp).getTime() < VATIS_FRESH_MS;

        if (newerThanFeed || (online && fresh)) {
            result[atisType] = entry.atis;
        }
    }

    return result;
}
