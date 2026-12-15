'use server';
import {PreferredRoute} from "@/types";
import {requestTimeout} from "@/lib/timeout";

const {CONFLICT_PROBING_PRD_ENDPOINT} = process.env;

export async function getRoutes(origin: string, dest?: string) {
    if (!origin) {
        return [];
    }

    const res = await fetch(`${CONFLICT_PROBING_PRD_ENDPOINT}?origin=${origin}&dest=${dest}`, {
        signal: requestTimeout(),
    }).catch(() => null);
    if (!res?.ok) return [];
    const data: PreferredRoute[] = await res.json();
    return data;

}
