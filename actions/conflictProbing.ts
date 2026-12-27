'use server';

import {
    ConflictAlert,
    ConflictExplanation,
    ConflictProbingBoundary,
    ConflictProbingConfigResponse,
    ConflictProbingResponse,
    Waypoint
} from "@/types/conflict-probing";
import {shareRequest} from "@/lib/shareRequest";
import {requestTimeout} from "@/lib/timeout";
import {toConflictAlerts} from "@/lib/conflicts";

const {CONFLICT_PROBING_DATA_ENDPOINT} = process.env;
const {CONFLICT_PROBING_CONFIG_ENDPOINT} = process.env;
const {CONFLICT_PROBING_BOUNDARY_ENDPOINT} = process.env;
const {CONFLICT_PROBING_DECODE_ENDPOINT} = process.env;

const request = async (endpoint: string | undefined, name: string) => {
    const res = await fetch(endpoint || '', {
        method: 'GET',
        headers: {
            'Content-Type': 'application/json',
        },
        cache: 'no-store',
        signal: requestTimeout(),
    }).catch(() => null);

    if (!res?.ok) {
        throw new Error(`Failed to fetch conflict probing ${name}`);
    }

    return await res.json();
}

// The service updates every 15 seconds while someone asks for it.
const OLD_MS = 90 * 1000;

// Every enroute tab polls this data, which has the route and predictions of every aircraft.
const getData = shareRequest<ConflictProbingResponse>(async () => {
    const data = await request(CONFLICT_PROBING_DATA_ENDPOINT, 'data');
    // It only has a status while the service starts.
    if (!Array.isArray(data?.alerts)) throw new Error('Conflict probing has no data yet');

    return {...data, isOld: Date.now() - data.timestamp * 1000 > OLD_MS};
}, 2 * 1000);

export const fetchConflictProbingData = async (): Promise<ConflictProbingResponse> => getData();

/** Only what the minimap shows. */
export const fetchConflictAlerts = async (): Promise<{ alerts: ConflictAlert[], timestamp: number, isOld: boolean }> => {
    const {alerts, timestamp, isOld} = await getData();

    return {alerts: toConflictAlerts(alerts), timestamp, isOld};
}

export const fetchConflictProbingConfig = async (): Promise<ConflictProbingConfigResponse> =>
    request(CONFLICT_PROBING_CONFIG_ENDPOINT, 'config');

export const fetchConflictProbingBoundary = async (): Promise<ConflictProbingBoundary> =>
    request(CONFLICT_PROBING_BOUNDARY_ENDPOINT, 'boundary');

// No setting of its own, as it is next to the data.
const debugEndpoint = CONFLICT_PROBING_DATA_ENDPOINT?.replace(/\/data$/, '/debug');

/** Every callsign that is predicted. */
export const fetchExplainedCallsigns = async (): Promise<string[]> =>
    await request(debugEndpoint, 'debug') ?? [];

/** Null if the aircraft isn't predicted. */
export const fetchConflictExplanation = async (callsign: string): Promise<ConflictExplanation | null> =>
    request(`${debugEndpoint}?${new URLSearchParams({callsign})}`, 'debug');

/** The names of the fixes on a route in order, also of those that it only crosses on an airway. */
export const fetchRouteFixes = async (route: string): Promise<string[]> => {
    const fixes: Waypoint[] = await request(`${CONFLICT_PROBING_DECODE_ENDPOINT}?${new URLSearchParams({route})}`, 'route');
    return fixes.map(({name}) => name);
}
