'use client';
import React, {useState} from 'react';
import {Grid, Stack} from "@mui/material";
import MessageBar from "@/components/Tmu/MessageBar";
import ReleaseBoard from "@/components/Tmu/ReleaseBoard";
import type {ReleaseRequestWithUser} from "@/types";

/** Everything that a TMU does, on one screen. */
export default function TmuConsole({facilityIds, releaseRequests}: {
    facilityIds: string[],
    releaseRequests: ReleaseRequestWithUser[],
}) {

    const [recipients, setRecipients] = useState<string[]>([]);

    return (
        <Grid container columns={12} spacing={1}>
            <Grid size={7}>
                <ReleaseBoard initialRequests={releaseRequests} onAddress={(facility) => setRecipients([facility])}/>
            </Grid>
            <Grid size={5}>
                <Stack spacing={1}>
                    <MessageBar facilityIds={facilityIds} recipients={recipients} onRecipientsChange={setRecipients}/>
                </Stack>
            </Grid>
        </Grid>
    );
}
