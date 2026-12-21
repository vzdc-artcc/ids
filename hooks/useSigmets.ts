'use client';
import {fetchSigmets} from "@/actions/wx";
import {useServerQuery} from "@/hooks/useServerQuery";

const REFRESH_INTERVAL_MS = 2 * 60 * 1000;

/** The active domestic SIGMETs of the US, or undefined while they are loading. */
export const useSigmets = () => useServerQuery('sigmets', fetchSigmets, {interval: REFRESH_INTERVAL_MS}).data;
