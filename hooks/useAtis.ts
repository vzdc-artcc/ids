'use client';
import {useState} from "react";
import {AtisUpdate} from "@/types";
import {AtisType, PushedAtis, resolveAtis} from "@/lib/vatsim";
import {useVatsimFeed} from "@/components/Providers/RealtimeProvider";
import {useSocketEvent} from "@/hooks/useSocketEvent";

/** The current ATIS of an airport, from vATIS when it is integrated and from the VATSIM data feed otherwise. */
export function useAtis(icao: string) {
    const feed = useVatsimFeed();
    const [pushed, setPushed] = useState<Partial<Record<AtisType, PushedAtis>>>({});

    useSocketEvent(`${icao}-atis`, (atis: AtisUpdate) => {
        setPushed((prev) => ({
            ...prev,
            [atis.atisType]: {atis, receivedDuring: feed?.general.update_timestamp},
        }));
    });

    return {
        ...resolveAtis(icao, feed, pushed),
        loaded: !!feed,
    };
}
