import React from 'react';
import {Metadata} from "next";
import {fetchReleaseRequests} from "@/actions/release";
import {fetchNoticeFacilities, fetchTmuNotices} from "@/actions/tmu";
import TmuConsole from "@/components/Tmu/TmuConsole";
import {isOisEnabled} from "@/lib/ois";
import {getSession} from "@/lib/session";

export const metadata: Metadata = {
    title: 'TMU',
};

export default async function Page() {

    // Nothing but the navbar, which has the login button.
    if (!await getSession()) {
        return null;
    }

    const [releaseRequests, notices, facilities] = await Promise.all([
        fetchReleaseRequests(),
        fetchTmuNotices(),
        fetchNoticeFacilities(),
    ]);

    return <TmuConsole facilities={facilities} releaseRequests={releaseRequests} autoReleases={isOisEnabled()} initialNotices={notices}/>;
}
