'use client';
import {resolveAtis} from "@/lib/vatsim";
import {useAtisState} from "@/components/Providers/RealtimeProvider";

/** The current ATIS of an airport, from vATIS when it is integrated and from the VATSIM data feed otherwise. */
export function useAtis(icao: string) {
    const state = useAtisState();

    return {
        ...resolveAtis(icao, state),
        loaded: !!state.feed,
    };
}
