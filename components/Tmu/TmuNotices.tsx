'use client';
import React from 'react';
import {TmuNotice} from "@/generated/prisma/client";
import {Typography} from "@mui/material";
import {fetchSingleTmu} from "@/actions/tmu";
import NoticeText from "@/components/Tmu/NoticeText";
import {useMessageOnChange} from "@/hooks/useMessageOnChange";
import {useNow} from "@/hooks/useNow";
import {useServerQuery} from "@/hooks/useServerQuery";
import {useSocketEvent} from "@/hooks/useSocketEvent";
import {describeNoticeChanges} from "@/lib/messages";
import {isNoticeExpired, sortNotices} from "@/lib/ntml";

/** The TMU notices of a facility. Keep it mounted while hidden: it also announces changes to them. */
export default function TmuNotices({facilityId, initialNotices}: {
    facilityId: string,
    initialNotices: TmuNotice[],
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

    return notices && sortNotices(notices, now).map((notice) => (
        <Typography key={notice.id} fontSize={13} title={notice.original || undefined}
                    color={isNoticeExpired(notice, now) ? 'gray' : 'orange'}
                    sx={{overflowWrap: 'anywhere', whiteSpace: 'pre-line',}}>
            {isNoticeExpired(notice, now) ? `EXPIRED: ${notice.message}` : <NoticeText text={notice.message}/>}
        </Typography>
    ));
}
