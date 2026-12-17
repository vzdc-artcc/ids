'use server';

import {parseSigmets, Sigmet} from "@/lib/sigmet";
import {USER_AGENT} from "@/lib/userAgent";
import {requestTimeout} from "@/lib/timeout";

/** The active domestic SIGMETs of the US. Only what is displayed is sent, because the feed is over 100 KB. */
export const fetchSigmets = async (): Promise<Sigmet[]> => {
    const res = await fetch("https://aviationweather.gov/api/data/sigmet?format=json", {
        headers: {
            'User-Agent': USER_AGENT,
        },
        next: {
            revalidate: 60,
        },
        signal: requestTimeout(),
    });

    if (!res.ok) {
        throw new Error('Failed to fetch SIGMETs');
    }

    return parseSigmets(await res.json());
}
