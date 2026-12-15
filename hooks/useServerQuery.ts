'use client';
import {useEffect, useEffectEvent, useState} from "react";

type Options<T> = {
    /** Data rendered by the server. Skips the first fetch, and replaces `data` whenever the server sends new data. */
    initialData?: T,
    /** Refetch this many milliseconds after the previous fetch finished, so slow responses never pile up. */
    interval?: number,
    enabled?: boolean,
}

/**
 * Loads data through a server action. Refetches when `key` changes, so `key` must identify everything `query` uses.
 * Next.js runs the server actions of a tab one at a time: prefer one action that loads everything over several queries.
 */
export function useServerQuery<T>(key: string, query: () => Promise<T>, {initialData, interval, enabled = true}: Options<T> = {}) {
    const [source, setSource] = useState(initialData);
    const [result, setResult] = useState<{ key: string, data: T } | undefined>(initialData === undefined ? undefined : {key, data: initialData});
    const [failedKey, setFailedKey] = useState<string>();
    const [version, setVersion] = useState(0);

    if (source !== initialData) {
        setSource(initialData);
        setResult(initialData === undefined ? undefined : {key, data: initialData});
    }

    const runQuery = useEffectEvent(query);
    const skipFirstFetch = initialData !== undefined && version === 0;

    useEffect(() => {
        if (!enabled) return;

        let ignore = false;
        let timeoutId: ReturnType<typeof setTimeout>;

        const load = async () => {
            try {
                const data = await runQuery();
                if (ignore) return;
                setResult({key, data});
                setFailedKey(undefined);
            } catch (error) {
                if (ignore) return;
                console.error(`Error loading ${key}:`, error);
                setFailedKey(key);
            }
            if (interval) timeoutId = setTimeout(load, interval);
        };

        if (!skipFirstFetch) {
            load().then();
        } else if (interval) {
            timeoutId = setTimeout(load, interval);
        }

        return () => {
            ignore = true;
            clearTimeout(timeoutId);
        };
    }, [key, enabled, interval, skipFirstFetch, version]);

    return {
        data: result?.key === key ? result.data : undefined,
        failed: failedKey === key,
        refresh: () => setVersion((v) => v + 1),
    };
}
