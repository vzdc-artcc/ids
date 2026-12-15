'use client';
import {useCallback, useSyncExternalStore} from "react";

const getServerSnapshot = () => null;

/** The current time in ms, rounded down to `interval`. Null until hydrated, so server and client markup always match. */
export function useNow(interval = 1000): number | null {
    const subscribe = useCallback((onChange: () => void) => {
        const intervalId = setInterval(onChange, Math.min(interval, 1000) / 2);
        return () => clearInterval(intervalId);
    }, [interval]);

    return useSyncExternalStore<number | null>(subscribe, () => Math.floor(Date.now() / interval) * interval, getServerSnapshot);
}
