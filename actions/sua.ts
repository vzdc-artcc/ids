'use server';

import {shareRequest} from "@/lib/shareRequest";
import {requestTimeout} from "@/lib/timeout";

const {SUA_ENDPOINT} = process.env;

type SuaRequest = {
    id: string;
    // Dates arrive as ISO strings.
    start: string;
    end: string;
    afiliation: string;
    details: string;
    missionNumber: string;
    user: {
        cid: string;
    };
    airspace: {
        id: string;
        identifier: string;
        bottomAltitude: number;
        topAltitude: number;
    }[];
}

const getSuaRequests = shareRequest<SuaRequest[]>(async () => {

    if (!SUA_ENDPOINT) {
        throw new Error('SUA_ENDPOINT is not defined in environment variables');
    }

    const response = await fetch(SUA_ENDPOINT, {
        method: 'GET',
        headers: {
            'Content-Type': 'application/json',
        },
        signal: requestTimeout(),
    });

    if (!response.ok) {
        throw new Error('Failed to fetch SUA data');
    }

    return await response.json();
}, 10 * 1000);

export const fetchSuaRequests = async (): Promise<SuaRequest[]> => getSuaRequests();
