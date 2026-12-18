import type {ReleaseRequest} from "@/generated/prisma/client";
import type {PublicUser} from "@/lib/publicUser";

/** In order of urgency: the last one is the closest to departure. */
export const AIRCRAFT_STATES = ['RAMP', 'PUSH', 'TAXI', 'HOLD', 'READY'];

export const AIRCRAFT_TYPES = {
    J: 'JET',
    P: 'PROPELLER',
    H: 'HEAVY',
    S: 'SUPER',
    FPL: 'OTHER',
};

export const RELEASE_MODES = ['window', 'before', 'after'] as const;

export type ReleaseMode = typeof RELEASE_MODES[number];

/** A release held in OIS. `mine` is false when a person or another tool holds it: then IDS never changes or clears it. */
export type OisHold = {
    kind: 'cfr' | 'fca' | 'gdp',
    fcaId?: string,
    mine: boolean,
    /** The version of an FCA release when IDS issued it. Clearing it needs one, and a flight that no longer crosses the
     * FCA is not in its traffic list, where the current version is. */
    version?: number,
};

/** The flight plan that OIS has for a callsign, for the controller to cross-check. */
export type OisFlightPlan = {
    departure: string,
    arrival: string,
    aircraftType: string,
};

/** The `ois` column of a release request. */
export type OisRelease = OisFlightPlan & {
    /** True while the release time came from OIS: its holds, or ANY when nothing meters the flight. */
    auto: boolean,
    /** Who made the time in OIS: OIS by itself, or a person there. Only while `auto`. */
    source?: 'auto' | 'ois',
    holds: OisHold[],
    groundStop?: boolean,
    /** The locked time OIS last showed for the flight (ISO). Sync follows a change of it. */
    cfr?: string,
};

/** Why OIS can't give release times right now. */
/** SYNC comes from the websocket server: the IDS refused or failed its sync, so changes made in OIS do not show. */
export type OisProblem = 'TOKEN' | 'LIMIT' | 'DOWN' | 'TIMEOUT' | 'FORMAT' | 'FEED' | 'SYNC';

export const OIS_PROBLEM_TEXT: Record<OisProblem, string> = {
    TOKEN: 'REJECTS THE IDS TOKEN',
    LIMIT: 'RATE LIMIT REACHED',
    DOWN: 'IS DOWN',
    TIMEOUT: 'IS NOT ANSWERING',
    FORMAT: 'ANSWERS IN AN UNKNOWN FORMAT',
    FEED: 'HAS NO LIVE VATSIM DATA',
    SYNC: 'CHANGES DO NOT REACH THE IDS',
};

/** Sent by the websocket server, which holds a live connection to OIS and syncs the releases. */
export type OisStatus = {
    /** Whether OIS's change notifications arrive. Without them, changes show up within a minute. */
    connected: boolean,
    problem: OisProblem | null,
};

export type ReleaseRequestWithUser = ReleaseRequest & {
    startedBy: PublicUser,
}

export type QueuedReleaseRequest = ReleaseRequestWithUser & {
    /** Position among the unreleased requests to the same destination, or -1 if already released. */
    queuePosition: number,
}
