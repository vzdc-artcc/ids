'use client';
import {useState} from "react";

/** State that starts from a server-rendered prop and follows it whenever the server sends a new one. */
export function useServerState<T>(serverValue: T) {
    const [source, setSource] = useState(serverValue);
    const [value, setValue] = useState(serverValue);

    if (source !== serverValue) {
        setSource(serverValue);
        setValue(serverValue);
    }

    return [source === serverValue ? value : serverValue, setValue] as const;
}
