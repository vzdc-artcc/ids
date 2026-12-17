'use client';
import React from 'react';
import {TmuNotice} from "@/generated/prisma/client";
import {Box, Grid, Typography} from "@mui/material";
import {fetchSingleTmu} from "@/actions/tmu";
import MessageQueue from "@/components/Message/MessageQueue";
import NoticeText from "@/components/Tmu/NoticeText";
import {useMessageOnChange} from "@/hooks/useMessageOnChange";
import {useNow} from "@/hooks/useNow";
import {useServerQuery} from "@/hooks/useServerQuery";
import {useSigmets} from "@/hooks/useSigmets";
import {useSocketEvent} from "@/hooks/useSocketEvent";
import {describeNoticeChanges} from "@/lib/messages";
import {isNoticeExpired, sortNotices} from "@/lib/ntml";
import {describeNewSigmets} from "@/lib/sigmet";

export default function TmuGridItem({facilityId, initialNotices, big}: {
    facilityId: string,
    initialNotices: TmuNotice[],
    big?: boolean
}) {

    const {data: notices, refresh} = useServerQuery(`tmu-${facilityId}`, () => fetchSingleTmu(facilityId), {
        initialData: initialNotices,
    });

    const now = useNow(10 * 1000);

    useSocketEvent('tmu-notices', (facilityIds: string[]) => {
        if (facilityIds.includes(facilityId)) refresh();
    });

    useMessageOnChange(
        notices && Object.fromEntries(notices.map(({id, message, expiresAt}) => [id, {message, expiresAt}])),
        describeNoticeChanges,
    );

    const sigmets = useSigmets();
    useMessageOnChange(
        sigmets && Object.fromEntries(sigmets.filter(({region}) => region === 'Eastern').map((sigmet) => [sigmet.id, sigmet])),
        describeNewSigmets,
    );

    return (
        <Grid size={big ? 4 : 3} height={250} sx={{border: 1, display: 'flex', flexDirection: 'column',}}>
            <MessageQueue/>
            <Box sx={{flexShrink: 0, maxHeight: '40%', overflowY: 'auto', borderTop: 1,}}>
                <Typography variant="h6">TMU</Typography>
                {notices && sortNotices(notices, now).map((notice) => (
                    <Typography key={notice.id} fontSize={13} title={notice.original || undefined}
                                color={isNoticeExpired(notice, now) ? 'gray' : 'orange'}
                                sx={{overflowWrap: 'anywhere', whiteSpace: 'pre-line',}}>
                        {isNoticeExpired(notice, now) ? `EXPIRED: ${notice.message}` : <NoticeText text={notice.message}/>}
                    </Typography>
                ))}
            </Box>
        </Grid>
    );
}
