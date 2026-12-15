'use client';
import {useEffect, useEffectEvent} from "react";
import {socket} from "@/lib/socket";

/** Runs `handler` for every `event` from the websocket. The handler always sees the latest props and state. */
export function useSocketEvent<T extends unknown[]>(event: string, handler: (...args: T) => void) {
    const onEvent = useEffectEvent(handler);

    useEffect(() => {
        const listener = (...args: unknown[]) => onEvent(...args as T);
        socket.on(event, listener);
        return () => {
            socket.off(event, listener);
        };
    }, [event]);
}
