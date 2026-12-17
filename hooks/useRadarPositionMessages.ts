'use client';
import {useTrainingMode} from "@/components/Providers/TrainingModeProvider";
import {useMessageOnChange} from "@/hooks/useMessageOnChange";
import {describePositionChanges} from "@/lib/messages";
import type {VnasPosition} from "@/types";

/** Adds a message when one of the displayed radar positions opens or closes. Pass undefined while there is no data. */
export function useRadarPositionMessages(positions: VnasPosition[] | undefined) {
    const trainingMode = useTrainingMode();

    // One value with all names, so that a position which closes and opens again is a change both times.
    const open = positions && [...new Set(positions.map(({facilityId, name}) => `${facilityId} ${name}`))].sort();

    useMessageOnChange(open && !trainingMode ? {open} : undefined, ([{from, to}]) => describePositionChanges(from, to));
}
