'use client';
import React, {useState} from 'react';
import {Grid, Stack} from "@mui/material";
import MessageBar from "@/components/Tmu/MessageBar";
import NoticeComposer from "@/components/Tmu/NoticeComposer";
import NoticeList from "@/components/Tmu/NoticeList";
import ReleaseBoard from "@/components/Tmu/ReleaseBoard";
import {useTmuNotices} from "@/hooks/useTmuNotices";
import type {NoticeFacility} from "@/lib/ntml";
import type {ReleaseRequestWithUser, TmuNoticeWithFacilities} from "@/types";

/** Everything that a TMU does, on one screen. */
export default function TmuConsole({facilities, releaseRequests, autoReleases, initialNotices}: {
    facilities: NoticeFacility[],
    autoReleases: boolean,
    releaseRequests: ReleaseRequestWithUser[],
    initialNotices: TmuNoticeWithFacilities[],
}) {

    const facilityIds = facilities.map(({id}) => id);
    const [recipients, setRecipients] = useState<string[]>([]);
    const {notices, save} = useTmuNotices(initialNotices);

    return (
        <Grid container columns={12} spacing={1}>
            <Grid size={7}>
                <ReleaseBoard initialRequests={releaseRequests} autoReleases={autoReleases} onAddress={(facility) => setRecipients([facility])}/>
            </Grid>
            <Grid size={5}>
                <Stack spacing={1}>
                    <MessageBar facilityIds={facilityIds} recipients={recipients} onRecipientsChange={setRecipients}
                                notices={notices} saveNotices={save}/>
                    <NoticeComposer facilities={facilities} saveNotices={save}/>
                    <NoticeList notices={notices} allIds={facilityIds} saveNotices={save}/>
                </Stack>
            </Grid>
        </Grid>
    );
}
