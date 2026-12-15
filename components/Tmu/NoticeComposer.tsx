'use client';
import React, {useState} from 'react';
import {Box, Button, Checkbox, FormControlLabel, IconButton, Stack, TextField, Typography} from "@mui/material";
import {Close} from "@mui/icons-material";
import {toast} from "react-toastify";
import {createTmuNotices, NoticeInput} from "@/actions/tmu";
import EndTimeInput from "@/components/Tmu/EndTimeInput";
import FacilityPicker from "@/components/Tmu/FacilityPicker";
import NoticeText from "@/components/Tmu/NoticeText";
import {useNow} from "@/hooks/useNow";
import type {SaveNotices} from "@/hooks/useTmuNotices";
import {NoticeFacility, parseEndTime, parseNotice, splitNotices, suggestFacilities} from "@/lib/ntml";

type Changes = {
    facilityIds?: string[],
    endTime?: string,
}

/** Turns pasted text into notices, one for each line, to check and publish together. */
export default function NoticeComposer({facilities, saveNotices}: {
    facilities: NoticeFacility[],
    saveNotices: SaveNotices,
}) {

    const now = useNow(10 * 1000);
    const allIds = facilities.map(({id}) => id);
    const [text, setText] = useState('');
    const [isOneNotice, setIsOneNotice] = useState(false);
    // What the TMU changed, by line. It survives changes to the other lines.
    const [changes, setChanges] = useState<Record<string, Changes>>({});
    const [isPublishing, setIsPublishing] = useState(false);

    const lines = isOneNotice ? [text.trim()].filter((line) => line) : splitNotices(text);
    const drafts = lines.map((line) => ({
        line,
        facilityIds: suggestFacilities(line, facilities),
        // An advisory keeps its lines.
        ...(isOneNotice ? {message: line, endTime: parseNotice(line).endTime} : parseNotice(line)),
        ...changes[line],
    }));

    const change = (line: string, newChanges: Changes) =>
        setChanges((current) => ({...current, [line]: {...current[line], ...newChanges}}));

    const removeLine = (line: string) =>
        setText(isOneNotice ? '' : text.split('\n').filter((other) => other.trim() !== line).join('\n'));

    const publish = async () => {
        const notices: NoticeInput[] = [];
        for (const {message, original, endTime, facilityIds} of drafts) {
            const expiresAt = parseEndTime(endTime);
            if (expiresAt === undefined) {
                toast.error(`"${endTime}" is not a time.`);
                return;
            }
            if (facilityIds.length === 0) {
                toast.error(`Pick who gets "${message}".`);
                return;
            }
            notices.push({message, original, expiresAt, facilityIds});
        }

        setIsPublishing(true);
        const isSaved = await saveNotices(() => createTmuNotices(notices), notices.flatMap(({facilityIds}) => facilityIds));
        setIsPublishing(false);
        if (!isSaved) return;

        setText('');
        setChanges({});
        setIsOneNotice(false);
    }

    return (
        <Box role="group" aria-label="New notices" sx={{border: 1, p: 1,}}>
            <Stack direction="row" justifyContent="space-between" alignItems="center">
                <Typography variant="h6">NEW NOTICES</Typography>
                <FormControlLabel label="One notice" slotProps={{typography: {fontSize: 13,}}} sx={{mr: 0,}}
                                  title="Keeps all lines together, for example for an advisory"
                                  control={<Checkbox size="small" color="warning" sx={{py: 0,}} checked={isOneNotice}
                                                     onChange={(e) => setIsOneNotice(e.target.checked)}/>}/>
            </Stack>
            <TextField multiline fullWidth color="warning" minRows={2} maxRows={8} size="small"
                       placeholder="Paste NTML entries or type. Each line is a notice." value={text}
                       onChange={(e) => setText(e.target.value)}
                       slotProps={{htmlInput: {'aria-label': 'Notices'}, input: {sx: {fontSize: 13,}}}}/>
            {drafts.map(({line, message, original, facilityIds, endTime}) => (
                <Box key={line} role="group" aria-label={message} sx={{borderBottom: '1px solid #333', py: 0.5,}}>
                    <Typography fontSize={13} color="orange" title={original}
                                sx={{overflowWrap: 'anywhere', whiteSpace: 'pre-line',}}>
                        <NoticeText text={message}/>
                    </Typography>
                    <Stack direction="row" spacing={1} alignItems="flex-end">
                        <FacilityPicker allIds={allIds} value={facilityIds} label="Facilities"
                                        onChange={(ids) => change(line, {facilityIds: ids})}/>
                        <EndTimeInput value={endTime} now={now} onChange={(value) => change(line, {endTime: value})}/>
                        <IconButton size="small" title="Remove" aria-label={`Remove ${message}`} onClick={() => removeLine(line)}>
                            <Close fontSize="small"/>
                        </IconButton>
                    </Stack>
                </Box>
            ))}
            {drafts.length > 0 &&
                <Box sx={{textAlign: 'right', mt: 1,}}>
                    <Button variant="contained" size="small" loading={isPublishing} onClick={publish}>Publish {drafts.length}</Button>
                </Box>}
        </Box>
    );
}
