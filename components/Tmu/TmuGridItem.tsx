'use client';
import React from 'react';
import {TmuNotice} from "@/generated/prisma/client";
import {Box, Grid, Typography} from "@mui/material";
import {fetchSingleTmu} from "@/actions/tmu";
import MessageQueue from "@/components/Message/MessageQueue";
import {useMessageOnChange} from "@/hooks/useMessageOnChange";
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

    useSocketEvent(`${facilityId}-tmu`, refresh);

    useMessageOnChange(notices && {notices: notices.map((notice) => notice.message)}, ([{from = [], to = []}]) => {
        const added = to.some((message) => !from.includes(message));
        const removed = from.some((message) => !to.includes(message));
        // Only the order changed.
        if (!added && !removed) return [];

        return [{text: `TMU NOTICE ${added && removed ? 'CHANGED' : added ? 'ADDED' : 'REMOVED'}`, priority: 'medium'}];
    });

    return (
        <Grid size={big ? 4 : 3} height={250} sx={{border: 1, display: 'flex', flexDirection: 'column',}}>
            <MessageQueue/>
            <Box sx={{flexShrink: 0, maxHeight: '40%', overflowY: 'auto', borderTop: 1,}}>
                <Typography variant="h6">TMU</Typography>
                {notices?.map((notice) => (
                    <Typography key={notice.id} color="orange" fontSize={13}
                                sx={{overflowWrap: 'anywhere',}}>{notice.message}</Typography>
                ))}
            </Box>
        </Grid>
    );
}
