'use client';
import React, {createContext, useCallback, useContext, useEffect, useRef, useState} from 'react';
import {fetchMetars} from "@/actions/atis";

// The server caches METARs for 2 minutes, so asking more often than this gains nothing.
const REFRESH_INTERVAL_MS = 60 * 1000;

type MetarContextValue = {
    metars: Record<string, string>,
    /** Starts loading METARs for an airport. Returns a function that stops it. */
    watch: (icao: string) => () => void,
}

const MetarContext = createContext<MetarContextValue | null>(null);

/** The current METAR for a complete, uppercase ICAO code, or undefined while it is loading. */
export const useMetar = (icao: string, enabled = true): string | undefined => {
    const context = useContext(MetarContext);
    if (!context) throw new Error('useMetar must be used inside MetarProvider');

    const {metars, watch} = context;
    const active = enabled && icao.length === 4;

    useEffect(() => {
        if (active) return watch(icao);
    }, [active, icao, watch]);

    return active ? metars[icao] : undefined;
};

/** Loads the METARs of every airport on the page with one request, instead of one request per airport. */
export default function MetarProvider({children}: { children: React.ReactNode }) {

    const [metars, setMetars] = useState<Record<string, string>>({});
    const watchers = useRef(new Map<string, number>());
    const requested = useRef(new Set<string>());

    const load = useCallback(async (icaos: string[]) => {
        if (icaos.length === 0) return;
        try {
            const loaded = await fetchMetars(icaos);
            setMetars((prev) => ({...prev, ...loaded}));
        } catch (error) {
            console.error('Error fetching METARs:', error);
        }
    }, []);

    const watch = useCallback((icao: string) => {
        const count = watchers.current.get(icao) || 0;
        watchers.current.set(icao, count + 1);

        if (count === 0) {
            // Airports that mount together end up in the same request.
            if (requested.current.size === 0) {
                setTimeout(() => {
                    const icaos = [...requested.current];
                    requested.current.clear();
                    load(icaos).then();
                });
            }
            requested.current.add(icao);
        }

        return () => {
            const remaining = (watchers.current.get(icao) || 1) - 1;
            if (remaining > 0) {
                watchers.current.set(icao, remaining);
            } else {
                watchers.current.delete(icao);
            }
        };
    }, [load]);

    useEffect(() => {
        const intervalId = setInterval(() => load([...watchers.current.keys()]), REFRESH_INTERVAL_MS);
        return () => clearInterval(intervalId);
    }, [load]);

    return (
        <MetarContext value={{metars, watch}}>
            {children}
        </MetarContext>
    );
}
