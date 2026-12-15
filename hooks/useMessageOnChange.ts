'use client';
import {useEffect, useEffectEvent, useRef} from "react";
import {useAddMessages} from "@/components/Providers/MessagesProvider";
import type {NewMessage} from "@/lib/messageStore";

export type Change<T> = {
    key: string,
    /** Undefined if the value was never shown before. */
    from?: T,
    /** Undefined if the value is not shown anymore. */
    to?: T,
}

/**
 * Adds messages when the displayed values change, no matter if that is because of an event, a refresh, or a reconnect.
 * Pass undefined while loading: the first values are only the starting point. A value that disappears is remembered, so
 * it is not a change if it comes back the same. Values are compared as JSON.
 */
export function useMessageOnChange<T>(values: Record<string, T> | undefined, describe: (changes: Change<T>[]) => NewMessage[]) {
    const addMessages = useAddMessages();
    const shown = useRef<Record<string, T>>(undefined);
    const known = useRef<Record<string, T>>({});

    const compare = useEffectEvent(() => {
        if (!values) return;

        const previous = shown.current;
        const remembered = known.current;
        shown.current = values;
        known.current = {...remembered, ...values};
        if (!previous) return;

        const changes: Change<T>[] = [
            ...Object.keys(values)
                .filter((key) => JSON.stringify(values[key]) !== JSON.stringify(remembered[key]))
                .map((key) => ({key, from: remembered[key], to: values[key]})),
            ...Object.keys(previous)
                .filter((key) => !(key in values))
                .map((key) => ({key, from: previous[key]})),
        ];
        if (changes.length > 0) addMessages(describe(changes));
    });

    const signature = JSON.stringify(values);

    useEffect(() => compare(), [signature]);
}
