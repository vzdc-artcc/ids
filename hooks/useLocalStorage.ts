'use client';
import {useCallback, useSyncExternalStore} from "react";

// The storage event only reaches other tabs, so this tab's writes notify these.
const listeners = new Set<() => void>();

const subscribe = (listener: () => void) => {
    listeners.add(listener);
    window.addEventListener('storage', listener);
    return () => {
        listeners.delete(listener);
        window.removeEventListener('storage', listener);
    };
};

const read = (key: string) => {
    try {
        return localStorage.getItem(key);
    } catch {
        return null;
    }
};

/** A string kept in local storage, shared by every tab of this browser. It is `fallback` while rendered on the server. */
export function useLocalStorage(key: string, fallback = '') {
    const value = useSyncExternalStore(subscribe, () => read(key) ?? fallback, () => fallback);

    const setValue = useCallback((newValue: string) => {
        try {
            if (newValue) {
                localStorage.setItem(key, newValue);
            } else {
                localStorage.removeItem(key);
            }
        } catch (error) {
            // Full or blocked storage: the value would be lost, so say so.
            console.error(`Could not save ${key}:`, error);
        }
        listeners.forEach((listener) => listener());
    }, [key]);

    return [value, setValue] as const;
}
