'use client';
import {useEffect, useState} from "react";

/** The value once it has not changed for `delay` ms, e.g. to search only after typing. */
export function useDebounced<T>(value: T, delay = 200): T {
    const [debounced, setDebounced] = useState(value);

    useEffect(() => {
        const timeoutId = setTimeout(() => setDebounced(value), delay);
        return () => clearTimeout(timeoutId);
    }, [value, delay]);

    return debounced;
}
