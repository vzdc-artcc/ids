'use server';

import {z} from "zod";
import {revalidatePath} from "next/cache";
import prisma from "@/lib/prisma";
import {getSession} from "@/lib/session";
import {publicUserSelect} from "@/lib/publicUser";
import {compareByAircraftState} from "@/lib/releaseRequest";
import type {QueuedReleaseRequest, ReleaseRequestWithUser} from "@/types";

const includeStartedBy = {
    startedBy: {
        select: publicUserSelect,
    },
};

export const fetchReleaseRequestsFiltered = async (cid: string, facility: string): Promise<QueuedReleaseRequest[]> => {
    const releaseRequests = await fetchReleaseRequests();
    const queue = releaseRequests.filter((rr) => !rr.released).sort(compareByAircraftState);

    return releaseRequests
        .filter((rr) => rr.startedBy.cid === cid || rr.initFacility === facility)
        .map((rr) => ({
            ...rr,
            queuePosition: queue.filter((q) => q.destination === rr.destination).findIndex((q) => q.id === rr.id),
        }));
}

export const fetchReleaseRequests = async (): Promise<ReleaseRequestWithUser[]> => {
    return prisma.releaseRequest.findMany({
        orderBy: {
            initTime: 'asc',
        },
        include: includeStartedBy,
    });
}

/** Deletes a release request. Returns false if someone else already deleted it. */
export const deleteReleaseRequest = async (id: string): Promise<boolean> => {
    const count = await deleteReleaseRequestsById([id]);

    revalidatePath('/app/tmu');

    return count > 0;
}

export const deleteReleaseRequestsById = async (ids: string[]): Promise<number> => {
    const {count} = await prisma.releaseRequest.deleteMany({
        where: {
            id: {
                in: ids,
            },
        },
    });

    return count;
}

export const createReleaseRequest = async (facility: string, formData: FormData) => {

    const releaseRequestZ = z.object({
        callsign: z.string().min(1, "Callsign is required").toUpperCase(),
        origin: z.string().min(3, "Origin must be 3 or 4 characters").max(4, "Origin must be 3 or 4 characters").toUpperCase(),
        destination: z.string().min(3, "Destination must be 3 or 4 characters").max(4, "Destination must be 3 or 4 characters").toUpperCase(),
        aircraftType: z.string().toUpperCase().optional(),
        initState: z.string().toUpperCase().min(1, "Initial state is required"),
        freeText: z.string().toUpperCase().optional(),
    });

    const result = releaseRequestZ.safeParse({
        callsign: formData.get('callsign'),
        origin: formData.get('origin'),
        destination: formData.get('destination'),
        aircraftType: formData.get('aircraftType'),
        initState: formData.get('initState'),
        freeText: formData.get('freeText'),
    });

    if (result.error) {
        return { errors: result.error.issues };
    }

    const session = await getSession();

    if (!session) {
        throw new Error("No session");
    }

    const request = await prisma.releaseRequest.create({
        data: {
            callsign: result.data.callsign,
            origin: result.data.origin.startsWith('K') && result.data.origin.length === 4 ? result.data.origin.substring(1) : result.data.origin,
            destination: result.data.destination.startsWith('K') && result.data.destination.length === 4 ? result.data.destination.substring(1) : result.data.destination,
            aircraftType: result.data?.aircraftType,
            freeText: result.data?.freeText,
            initFacility: facility.toUpperCase(),
            initState: result.data.initState,
            startedById: session.user.id,
        },
    });

    return { request };
}

export const setReleaseTime = async (id: string, mode: 'window' | 'before' | 'after', time?: Date,) => {
    const r = await prisma.releaseRequest.update({
        where: {
            id,
        },
        data: {
            releaseTime: time || null,
            released: true,
            condition: mode,
        },
        include: includeStartedBy,
    });

    revalidatePath('/app/tmu');
    return r;
}

export const removeReleaseTime = async (id: string) => {
    const r = await prisma.releaseRequest.update({
        where: {
            id,
        },
        data: {
            releaseTime: null,
            released: false,
            condition: null,
        },
        include: includeStartedBy,
    });

    revalidatePath('/app/tmu');
    return r;
}

export const deleteReleaseRequests = async (onlyPast: boolean) => {
    if (onlyPast) {
        await prisma.releaseRequest.deleteMany({
            where: {
                releaseTime: {
                    lt: new Date(Date.now() - 1000*60*20),
                },
            },
        });
    } else {
        await prisma.releaseRequest.deleteMany();
    }

    revalidatePath('/', 'layout');
}

export const notifyNewReleaseStatus = async (id: string, status: string, freeText: string) => {
    return prisma.releaseRequest.update({
        where: {
            id,
        },
        data: {
            initState: status,
            freeText: freeText,
        },
        include: includeStartedBy,
    });
}