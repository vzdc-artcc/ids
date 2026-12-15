'use client';
import React from 'react';
import {TmuNotice} from "@/generated/prisma/client";
import {Grid, Typography} from "@mui/material";
import {toast} from "react-toastify";
import {fetchSingleTmu} from "@/actions/tmu";
import {useServerQuery} from "@/hooks/useServerQuery";
import {useSocketEvent} from "@/hooks/useSocketEvent";

export default function TmuGridItem({facilityId, initialNotices, big}: {
    facilityId: string,
    initialNotices: TmuNotice[],
    big?: boolean
}) {

    const {data: notices, refresh} = useServerQuery(`tmu-${facilityId}`, () => fetchSingleTmu(facilityId), {
        initialData: initialNotices,
    });

    useSocketEvent(`${facilityId}-tmu`, () => {
        refresh();
        toast.info(`${facilityId} TMU broadcasts have been updated.`);
    });

    return (
        <Grid size={big ? 4 : 3} height={250} sx={{border: 1, overflowY: 'auto',}}>
            <Typography variant="h6">TMU</Typography>
            {notices?.map((notice) => (
                <Typography key={notice.id} color="orange" fontSize={13}>{notice.message}</Typography>
            ))}
        </Grid>
    );
}
