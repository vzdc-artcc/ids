import {checkOisHealth, getOisProblem} from "@/lib/ois";
import {requestOisSync} from "@/lib/oisRelease";

export const dynamic = 'force-dynamic';

// Called by the websocket server when OIS reports a change to releases, and every minute. It tells the browsers to
// refresh when a time changed, and shows the problem in the status lines.
export async function POST() {
    await checkOisHealth();
    const changed = await requestOisSync();
    return Response.json({changed, problem: getOisProblem()});
}
