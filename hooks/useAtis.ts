'use client';
import {useState} from "react";
import {AtisUpdate} from "@/types";
import {AtisType, PushedAtis, resolveAtis} from "@/lib/vatsim";
import {useVatsimFeed} from "@/components/Providers/RealtimeProvider";
import {useTrainingMode} from "@/components/Providers/TrainingModeProvider";
import {useSocketEvent} from "@/hooks/useSocketEvent";

/** The current ATIS of an airport, from vATIS when it is integrated and from the VATSIM data feed otherwise. */
export function useAtis(icao: string) {
    const trainingMode = useTrainingMode();
    const latestFeed = useVatsimFeed();
    const feed = trainingMode ? undefined : latestFeed;
    const [pushed, setPushed] = useState<Partial<Record<AtisType, PushedAtis>>>({});

    useSocketEvent(`${icao}-atis`, (atis: AtisUpdate) => {
        setPushed((prev) => ({
            ...prev,
            [atis.atisType]: {atis, receivedDuring: feed?.general.update_timestamp},
        }));
    });

    return {
        ...resolveAtis(icao, feed, pushed),
        // There is no feed to wait for in training mode.
        loaded: trainingMode || !!feed,
    };
}
