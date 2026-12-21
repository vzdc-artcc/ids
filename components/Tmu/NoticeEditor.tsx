'use client';
import React, {useState} from 'react';
import {Box, Button, Stack, TextField} from "@mui/material";
import {toast} from "react-toastify";
import {updateTmuNotice} from "@/actions/tmu";
import EndTimeInput from "@/components/Tmu/EndTimeInput";
import FacilityPicker from "@/components/Tmu/FacilityPicker";
import type {SaveNotices} from "@/hooks/useTmuNotices";
import {formatZuluDate} from "@/lib/date";
import {isNoticeExpired, parseEndTime} from "@/lib/ntml";
import type {TmuNoticeWithFacilities} from "@/types";

export default function NoticeEditor({notice, allIds, now, saveNotices, onClose}: {
    notice: TmuNoticeWithFacilities,
    allIds: string[],
    now: number | null,
    saveNotices: SaveNotices,
    onClose: () => void,
}) {

    const currentFacilityIds = notice.broadcastedFacilities.map(({id}) => id);
    const currentEndTime = notice.expiresAt ? formatZuluDate(notice.expiresAt, true).substring(0, 4) : '';
    const [message, setMessage] = useState(notice.message);
    const [facilityIds, setFacilityIds] = useState(currentFacilityIds);
    const [endTime, setEndTime] = useState(currentEndTime);

    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        // The text has no date, so keep the date of an end time that was not changed. Once it is over, the same time means
        // the next one, as the label shows.
        const isCurrent = endTime === currentEndTime && !isNoticeExpired(notice, Date.now());
        const expiresAt = isCurrent ? notice.expiresAt : parseEndTime(endTime);
        if (expiresAt === undefined) {
            toast.error(`"${endTime}" is not a time.`);
            return;
        }

        const isSaved = await saveNotices(() => updateTmuNotice(notice.id, {
            message,
            original: notice.original ?? undefined,
            expiresAt,
            facilityIds,
        }), [...currentFacilityIds, ...facilityIds]);
        if (isSaved) onClose();
    }

    const handleKeyDown = (e: React.KeyboardEvent) => {
        if (e.key === 'Escape') onClose();
    }

    return (
        <Box component="form" aria-label="Edit notice" onSubmit={submit} onKeyDown={handleKeyDown}
             sx={{borderTop: '1px solid #333', py: 0.5,}}>
            <TextField variant="standard" color="warning" size="small" fullWidth autoFocus label="Notice" value={message}
                       multiline={notice.message.includes('\n')} onChange={(e) => setMessage(e.target.value)}/>
            <Stack direction="row" spacing={1} alignItems="flex-end" sx={{mt: 0.5,}}>
                <FacilityPicker allIds={allIds} value={facilityIds} onChange={setFacilityIds} label="Facilities"/>
                <EndTimeInput value={endTime} onChange={setEndTime} now={now}/>
                <Button size="small" color="inherit" onClick={onClose}>Cancel</Button>
                <Button type="submit" size="small" variant="contained">Save</Button>
            </Stack>
        </Box>
    );
}
