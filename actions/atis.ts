'use server';

import {USER_AGENT} from "@/lib/userAgent";
import {requestTimeout} from "@/lib/timeout";

const VATSIM_METAR_URL = "https://metar.vatsim.net/metar.php";

// METARs are issued roughly hourly (plus SPECIs) and metar.vatsim.net itself sends `max-age=600`,
// so a couple of minutes is plenty fresh. Every IDS client calls this action for every airport on
// screen, so without a shared cache the server hammers the API.
const CACHE_TTL_MS = 2 * 60 * 1000;
// After a failure (e.g. 429), wait before trying the upstream again for those airports.
const ERROR_BACKOFF_MS = 60 * 1000;
const MAX_AIRPORTS_PER_REQUEST = 50;
// Controllers can look up any airport, so drop the oldest METARs past this size.
const MAX_CACHED_AIRPORTS = 500;

type CacheEntry = { metar: string, expiresAt: number };

const cache = new Map<string, CacheEntry>();
const inFlight = new Map<string, Promise<void>>();

const store = (icao: string, metar: string, ttl: number) => {
    cache.delete(icao);
    cache.set(icao, {metar, expiresAt: Date.now() + ttl});
    if (cache.size > MAX_CACHED_AIRPORTS) {
        // Maps keep insertion order, so the first key is the oldest.
        cache.delete(cache.keys().next().value!);
    }
}

// metar.vatsim.net does prefix matching ("K" returns every K*** METAR), so only allow complete ICAO codes.
const ICAO_REGEX = /^[A-Z0-9]{4}$/;

// One request for all airports: a burst with one request per airport is enough to get rate limited.
const fetchFromUpstream = async (icaos: string[]): Promise<void> => {
    try {
        const res = await fetch(`${VATSIM_METAR_URL}?id=${icaos.join(',')}`, {
            cache: "no-store",
            headers: {
                'User-Agent': USER_AGENT,
                'Accept': 'text/plain',
            },
            signal: requestTimeout(),
        });

        if (!res.ok) {
            throw new Error(`metar.vatsim.net responded with ${res.status} for ${icaos.join(',')}`);
        }

        // One METAR per line, each starting with its ICAO code. Airports without a METAR are left out.
        const lines = (await res.text()).split('\n').map((line) => line.trim());
        for (const icao of icaos) {
            const metar = lines.find((line) => line.startsWith(`${icao} `)) ?? '';
            store(icao, metar, CACHE_TTL_MS);
        }
    } catch (error) {
        console.error('Error fetching METARs:', error);
        // Serve the last known METARs (or nothing) and back off instead of retrying on every request.
        for (const icao of icaos) {
            store(icao, cache.get(icao)?.metar ?? '', ERROR_BACKOFF_MS);
        }
    }
}

export const fetchMetars = async (icaos: string[]): Promise<Record<string, string>> => {
    const ids = [...new Set(icaos.map((icao) => icao.trim().toUpperCase()))]
        .filter((id) => ICAO_REGEX.test(id))
        .slice(0, MAX_AIRPORTS_PER_REQUEST);

    const expired = ids.filter((id) => (cache.get(id)?.expiresAt ?? 0) <= Date.now());

    // Collapse concurrent requests for the same airport into a single upstream call.
    const toFetch = expired.filter((id) => !inFlight.has(id));
    if (toFetch.length > 0) {
        const pending = fetchFromUpstream(toFetch).finally(() => toFetch.forEach((id) => inFlight.delete(id)));
        toFetch.forEach((id) => inFlight.set(id, pending));
    }
    await Promise.all(expired.map((id) => inFlight.get(id)));

    return Object.fromEntries(ids.map((id) => [id, cache.get(id)?.metar ?? '']));
}
