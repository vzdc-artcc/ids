import {createHmac, timingSafeEqual} from "node:crypto";
import {checkOisHealth, getOisProblem} from "@/lib/ois";
import {requestOisSync} from "@/lib/oisRelease";

export const dynamic = 'force-dynamic';

/**
 * The websocket server proves that it knows the OIS token with a key derived from it, so the token itself never
 * travels, and nobody else can make the IDS call OIS (and use up its rate limit).
 */
const getSyncKey = () => {
    const token = process.env.OIS_API_TOKEN;
    return token ? createHmac('sha256', token).update('ids-ois-sync').digest() : null;
}

const isAllowed = (request: Request) => {
    const expected = getSyncKey();
    const given = Buffer.from(request.headers.get('x-ois-sync-key') ?? '', 'hex');
    return !!expected && given.length === expected.length && timingSafeEqual(given, expected);
}

// Called by the websocket server when OIS reports a change to releases, and every minute. It tells the browsers to
// refresh when a time changed, and shows the problem in the status lines.
export async function POST(request: Request) {
    if (!isAllowed(request)) return Response.json({error: 'unauthorized'}, {status: 401});

    await checkOisHealth();
    const changed = await requestOisSync();
    return Response.json({changed, problem: getOisProblem()});
}
