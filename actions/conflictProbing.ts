'use server';

import {
    ConflictAlert,
    ConflictProbingBoundary,
    ConflictProbingConfigResponse,
    ConflictProbingResponse,
    Waypoint
} from "@/types/conflict-probing";
import {shareRequest} from "@/lib/shareRequest";
import {requestTimeout} from "@/lib/timeout";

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

// Every enroute tab polls this data, which has the route and predictions of every aircraft.
const getData = shareRequest<ConflictProbingResponse>(() => request(CONFLICT_PROBING_DATA_ENDPOINT, 'data'), 2 * 1000);

export const fetchConflictProbingData = async (): Promise<ConflictProbingResponse> => getData();

/** Only what the minimap shows. The rest of the data is far larger. */
export const fetchConflictAlerts = async (): Promise<ConflictAlert[]> => {
    const {alerts} = await getData();

    return alerts.map((aircraft) => ({
        callsign: aircraft.callsign,
        conflicting_callsign: aircraft.conflicting_callsign,
        conflict_level: aircraft.conflict_level,
        conflict_time_minutes_ahead: aircraft.conflict_time_minutes_ahead,
        latitude: aircraft.latitude,
        longitude: aircraft.longitude,
        altitude: aircraft.altitude,
        heading: aircraft.heading,
        track: [
            [aircraft.longitude, aircraft.latitude],
            ...aircraft.p_steps
                .filter(({mins}) => mins > 0 && mins < aircraft.conflict_time_minutes_ahead)
                .map(({longitude, latitude}): [number, number] => [longitude, latitude]),
            // For an alert, this is where it is at the time of the conflict.
            [aircraft.p_longitude, aircraft.p_latitude],
        ],
    }));
}

export const fetchConflictProbingConfig = async (): Promise<ConflictProbingConfigResponse> =>
    request(CONFLICT_PROBING_CONFIG_ENDPOINT, 'config');

export const fetchConflictProbingBoundary = async (): Promise<ConflictProbingBoundary> =>
    request(CONFLICT_PROBING_BOUNDARY_ENDPOINT, 'boundary');

/** The names of the fixes on a route in order, also of those that it only crosses on an airway. */
export const fetchRouteFixes = async (route: string): Promise<string[]> => {
    const fixes: Waypoint[] = await request(`${CONFLICT_PROBING_DECODE_ENDPOINT}?${new URLSearchParams({route})}`, 'route');
    return fixes.map(({name}) => name);
}
