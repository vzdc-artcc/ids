import type {ReleaseRequest} from "@/generated/prisma/client";
import type {PublicUser} from "@/lib/publicUser";

/** In order of urgency: the last one is the closest to departure. */
export const AIRCRAFT_STATES = ['RAMP', 'PUSH', 'TAXI', 'HOLD', 'READY'];

export type ReleaseRequestWithUser = ReleaseRequest & {
    startedBy: PublicUser,
}

export type QueuedReleaseRequest = ReleaseRequestWithUser & {
    /** Position among the unreleased requests to the same destination, or -1 if already released. */
    queuePosition: number,
}
