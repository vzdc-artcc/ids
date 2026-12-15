import {cache} from "react";
import {headers} from "next/headers";
import {auth} from "@/lib/auth";
import prisma from "@/lib/prisma";
import {requestTimeout} from "@/lib/timeout";
import {publicUserSelect} from "@/lib/publicUser";

// cache() shares one result between the layout, navbar, and page of a single request.

export const getSession = cache(async () => auth.api.getSession({
    headers: await headers(),
}));

/** For server actions, which anyone can call without opening a page. */
export const requireSession = async () => {
    const session = await getSession();
    if (!session) {
        throw new Error("No session");
    }
    return session;
}

export const getIsStaff = cache(async (cid: string): Promise<boolean> => {
    try {
        const res = await fetch(process.env.IS_STAFF_ENDPOINT?.replace('{cid}', cid) || '', {
            signal: requestTimeout(),
        });
        return res.ok && Boolean(await res.json());
    } catch (error) {
        console.error('Error checking staff status:', error);
        return false;
    }
});

export const getUserConsolidation = cache(async (userId: string) => prisma.radarConsolidation.findFirst({
    where: {
        userId,
    },
    include: {
        primarySector: {
            include: {
                radar: true,
            },
        },
        secondarySectors: {
            include: {
                radar: true,
            },
        },
        user: {
            select: publicUserSelect,
        },
    },
}));
