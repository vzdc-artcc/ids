import {requestTimeout} from "@/lib/timeout";
import type {SopAircraft, VatsimFlightPlan} from "@/types";

const VATSIM_DATA_URL = 'https://data.vatsim.net/v3/vatsim-data.json';

type Flight = { callsign: string, flight_plan: VatsimFlightPlan | null };

/**
 * The flight plan of a callsign that is online or has prefiled. Null if there is none.
 * Only for the browser: the feed has every flight, which is a lot of memory for the server.
 */
export const fetchFlightPlan = async (callsign: string): Promise<VatsimFlightPlan | null> => {
    const res = await fetch(VATSIM_DATA_URL, {signal: requestTimeout()});
    if (!res.ok) throw new Error(`VATSIM data feed: ${res.status}`);

    const {pilots, prefiles}: { pilots: Flight[], prefiles: Flight[] } = await res.json();
    return [...pilots, ...prefiles].find((flight) => flight.callsign === callsign && flight.flight_plan)?.flight_plan ?? null;
}

/** A filed altitude in hundreds of feet: "35000", "FL350", and "350" are all 350. Undefined if there is none. */
export const parseFiledAltitude = (altitude: string) => {
    const number = Number(altitude.match(/\d+/)?.[0] ?? 0);
    return (number >= 1000 ? Math.round(number / 100) : number) || undefined;
}

/** What the SOP calls an aircraft with these engines, like "2 JET". */
export const getSopAircraft = (engines?: string): SopAircraft | undefined => {
    if (engines?.endsWith(' JET')) return 'jet';
    if (engines?.endsWith(' TURBOPROP')) return 'tp';
    if (engines?.endsWith(' PISTON')) return 'pn';
    return undefined;
}
