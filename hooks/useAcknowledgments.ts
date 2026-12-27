import {useEffect, useMemo} from "react";
import {useLocalStorage} from "@/hooks/useLocalStorage";
import {acknowledge, canAcknowledge, isAcknowledged, updateAcknowledgments} from "@/lib/acknowledgments";
import type {Acknowledgments} from "@/lib/acknowledgments";
import {getConflictPairs, getPairKey} from "@/lib/conflicts";
import type {ConflictPair} from "@/lib/conflicts";
import type {ConflictAlert} from "@/types/conflict-probing";

const parse = (text: string): Acknowledgments => {
    try {
        return JSON.parse(text || '{}');
    } catch {
        return {};
    }
}

/**
 * Marks the conflicts that the controller acknowledged, in this browser only and until they change.
 * `alerts` is undefined while unknown, and `now` is the time of the data in milliseconds.
 */
export function useAcknowledgments(alerts: ConflictAlert[] | undefined, now: number) {
    const [stored, setStored] = useLocalStorage('conflict-acknowledgments');

    const before = useMemo(() => parse(stored), [stored]);
    const all = useMemo(() => getConflictPairs(alerts ?? []), [alerts]);
    const current = useMemo(() => alerts ? updateAcknowledgments(before, all, now) : before, [alerts, before, all, now]);

    useEffect(() => {
        if (current !== before) setStored(Object.keys(current).length ? JSON.stringify(current) : '');
    }, [current, before, setStored]);

    // Again, to sort the acknowledged ones last.
    const pairs = useMemo(() => {
        const hidden = new Set(all.filter((pair) => isAcknowledged(current, pair)).map(({key}) => key));
        return getConflictPairs((alerts ?? []).map((alert) => {
            const key = getPairKey(alert);
            return {...alert, acknowledged: hidden.has(key), change: current[key]?.change};
        }));
    }, [alerts, all, current]);

    const toggle = (pair: ConflictPair) => {
        const rest = Object.fromEntries(Object.entries(current).filter(([key]) => key !== pair.key));
        const next = pair.acknowledged || !canAcknowledge(pair) ? rest : {...rest, [pair.key]: acknowledge(pair, now)};
        setStored(Object.keys(next).length ? JSON.stringify(next) : '');
    }

    return {pairs, toggle};
}
