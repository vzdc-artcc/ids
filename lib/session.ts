import {cache} from "react";
import {headers} from "next/headers";
import {auth} from "@/lib/auth";
import {requestTimeout} from "@/lib/timeout";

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

/** For server actions of the admin section. Its layout does not protect them. */
export const requireStaff = async () => {
    const session = await requireSession();
    if (!await getIsStaff(session.user.cid)) {
        throw new Error("Not a staff member");
    }
    return session;
}
