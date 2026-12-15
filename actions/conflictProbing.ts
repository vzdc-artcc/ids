'use server';

import {ConflictAlert, ConflictProbingConfigResponse, ConflictProbingResponse} from "@/types/conflict-probing";
import {shareRequest} from "@/lib/shareRequest";
import {requestTimeout} from "@/lib/timeout";

const {CONFLICT_PROBING_DATA_ENDPOINT} = process.env;
const {CONFLICT_PROBING_CONFIG_ENDPOINT} = process.env;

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

/** Only what the alerts window shows. The rest of the data is far larger. */
export const fetchConflictAlerts = async (): Promise<ConflictAlert[]> => {
    const {alerts} = await getData();

    return alerts.map(({callsign, conflict_level, conflict_time_minutes_ahead}) => ({
        callsign,
        conflict_level,
        conflict_time_minutes_ahead,
    }));
}

export const fetchConflictProbingConfig = async (): Promise<ConflictProbingConfigResponse> =>
    request(CONFLICT_PROBING_CONFIG_ENDPOINT, 'config');
