'use server';

import {AtcData, ChartsFetchResponse} from "@/types";
import {USER_AGENT} from "@/lib/userAgent";
import {requestTimeout} from "@/lib/timeout";

export const fetchCharts = async (icao: string): Promise<ChartsFetchResponse> => {
    const id = icao.toUpperCase();
    const faaId = id.length === 4 && id.startsWith("K") ? id.substring(1) : id;

    const [chartsRes, atcRes] = await Promise.all([
        fetch(`https://api-v2.aviationapi.com/v2/charts?airport=${encodeURIComponent(id)}`, {
            headers: {
                'User-Agent': USER_AGENT,
            },
            next: {
                revalidate: 60 * 60, // 1 hour
            },
            signal: requestTimeout(),
        }).catch(() => null),
        fetch(`${process.env.CONFLICT_PROBING_ATC_DATA_ENDPOINT}?id=${encodeURIComponent(faaId)}`, {
            next: {
                revalidate: 60 * 60, // 1 hour
            },
            signal: requestTimeout(),
        }).catch(() => null),
    ]);

    const atcData: AtcData | undefined = atcRes?.ok ? await atcRes.json() : undefined;
    const chartsData = chartsRes?.ok ? await chartsRes.json() : undefined;

    return {
        atcData,
        airport_data: chartsData?.airport_data,
        charts: chartsData?.charts,
    };
}
