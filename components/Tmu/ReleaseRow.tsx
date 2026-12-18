'use client';
import React, {useState} from 'react';
import {Box, Checkbox, IconButton, InputBase, Tooltip} from "@mui/material";
import {AutoMode, Close, DeleteOutline} from "@mui/icons-material";
import {toast} from "react-toastify";
import {formatZuluDate} from "@/lib/date";
import {
    getFiledArrivalMismatch,
    getOis,
    getReleaseSource,
    getReleaseTimeText,
    isReleaseExpired,
    RELEASE_SOURCE_TAGS
} from "@/lib/releaseRequest";
import {parseReleaseTime, ReleaseTime} from "@/lib/releaseTime";
import type {ReleaseRequestWithUser} from "@/types";

/** Marks the time boxes, so that the board can tell them from other inputs, and Enter can go to the next one. */
export const TIME_BOX = 'data-release-time';

const toRelease = ({mode, time}: ReleaseTime) => ({released: true, releaseTime: time, condition: mode});

// Shorter than on the facility pages, to leave space for the free text.
const getShortTimeText = (release: Parameters<typeof getReleaseTimeText>[0]) => getReleaseTimeText(release).replace('AIRBORNE ', '');

const focusNextPending = (timeBox: HTMLElement) => {
    const timeBoxes = [...document.querySelectorAll<HTMLElement>(`[${TIME_BOX}]`)];
    const next = timeBoxes.slice(timeBoxes.indexOf(timeBox) + 1).find((box) => box.getAttribute(TIME_BOX) === 'pending');
    if (next) {
        next.focus();
    } else {
        timeBox.blur();
    }
}

export default function ReleaseRow({request, now, highlighted, selected, onSelect, onRelease, onRevoke, onAuto, onDelete, onAddress}: {
    request: ReleaseRequestWithUser,
    now: number,
    highlighted: boolean,
    selected: boolean,
    onSelect: (selected: boolean) => void,
    onRelease: (release: ReleaseTime) => void,
    onRevoke: () => void,
    /** Hands a time a TMU typed back to OIS. Only while OIS gives times. */
    onAuto?: () => void,
    onDelete: () => void,
    onAddress: () => void,
}) {

    const [input, setInput] = useState('');
    const typed = parseReleaseTime(input, now);
    const {callsign, origin, aircraftType, initState, freeText, initTime, initFacility, startedBy, released} = request;
    const ois = getOis(request);
    const filedArrival = getFiledArrivalMismatch(request);
    const source = getReleaseSource(request);

    const submit = (timeBox: HTMLElement) => {
        if (input.trim()) {
            const release = parseReleaseTime(input, Date.now());
            if (!release) {
                toast.error(`"${input}" is not a release time.`);
                return;
            }
            if (release.time && isReleaseExpired(toRelease(release), Date.now())) {
                toast.error(`${formatZuluDate(release.time, true)} has passed.`);
                return;
            }
            onRelease(release);
            setInput('');
        }
        focusNextPending(timeBox);
    }

    const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
        if (e.key === 'Enter') submit(e.currentTarget);
        if (e.key === 'Escape') setInput('');
    }

    return (
        <Box role="row" aria-label={callsign} sx={{
            display: 'grid',
            gridTemplateColumns: '24px 44px 84px minmax(0, 1fr) 72px 46px 104px 74px 24px 24px 24px',
            columnGap: 0.5,
            alignItems: 'center',
            height: 26,
            fontFamily: 'fontFamily',
            fontSize: 14,
            whiteSpace: 'nowrap',
            borderTop: '1px solid #333',
            backgroundColor: highlighted ? '#5d4037' : undefined,
        }}>
            <Checkbox size="small" color="warning" sx={{p: 0,}} checked={selected} onChange={(e) => onSelect(e.target.checked)}
                      slotProps={{input: {'aria-label': `Select ${callsign}`}}}/>
            <Box sx={{color: 'cyan', fontWeight: 'bold',}}>{origin}</Box>
            <Box title={ois ? `FILED: ${ois.departure} → ${ois.arrival} ${ois.aircraftType}` : undefined}
                 sx={{fontWeight: 'bold', overflow: 'hidden', textOverflow: 'ellipsis',}}>{callsign}</Box>
            <Box title={freeText || undefined} sx={{overflow: 'hidden', textOverflow: 'ellipsis',}}>
                {aircraftType} {initState}
                {source && <span title={RELEASE_SOURCE_TAGS[source].title} style={{color: 'gray', fontSize: 9,}}> {RELEASE_SOURCE_TAGS[source].tag}</span>}
                {!released && ois?.groundStop && <span title="Ground stop at the destination." style={{color: '#ff5252', fontWeight: 'bold',}}> GS</span>}
                {filedArrival && <span title="Filed destination" style={{color: '#ff5252',}}> ≠{filedArrival}</span>}
                {' '}<span style={{color: '#ff5252',}}>{freeText}</span>
            </Box>
            <Tooltip title={`Message ${initFacility}. Requested by ${startedBy.firstName} ${startedBy.lastName} (${startedBy.cid})`}>
                <Box component="button" type="button" onClick={onAddress} sx={{
                    p: 0,
                    border: 0,
                    background: 'none',
                    color: '#64b5f6',
                    font: 'inherit',
                    textAlign: 'left',
                    cursor: 'pointer',
                }}>{initFacility}</Box>
            </Tooltip>
            <Box sx={{color: 'darkgray',}}>{formatZuluDate(initTime, true)}</Box>
            {input ? (
                <Box sx={{fontWeight: 'bold', fontSize: 13, color: typed ? 'gold' : '#ff5252',}}>
                    {typed ? getShortTimeText(toRelease(typed)) : '?'}
                </Box>
            ) : (
                <Box sx={{fontWeight: 'bold', fontSize: 13, color: isReleaseExpired(request, now) ? '#ff5252' : 'limegreen',}}>
                    {released && getShortTimeText(request)}
                </Box>
            )}
            <InputBase value={input} onChange={(e) => setInput(e.target.value.toUpperCase())} onKeyDown={handleKeyDown}
                       inputProps={{
                           'aria-label': `Release time for ${callsign}`,
                           [TIME_BOX]: released ? 'released' : 'pending',
                           autoComplete: 'off',
                       }}
                       sx={{
                           fontSize: 14,
                           height: 22,
                           border: '1px solid',
                           borderColor: released ? '#555' : 'gold',
                           px: 0.5,
                           '&.Mui-focused': {outline: '2px solid gold',},
                       }}/>
            <IconButton size="small" sx={{p: 0, visibility: onAuto && released && !ois?.auto ? 'visible' : 'hidden',}}
                        title="Hand back to OIS: an automatic time replaces this one"
                        aria-label={`Hand ${callsign} back to OIS`} onClick={onAuto}>
                <AutoMode fontSize="small"/>
            </IconButton>
            <IconButton size="small" sx={{p: 0, visibility: released ? 'visible' : 'hidden',}} title="Remove release time"
                        aria-label={`Remove release time of ${callsign}`} onClick={onRevoke}>
                <Close fontSize="small"/>
            </IconButton>
            <IconButton size="small" sx={{p: 0,}} title="Delete request" aria-label={`Delete ${callsign}`} onClick={onDelete}>
                <DeleteOutline fontSize="small"/>
            </IconButton>
        </Box>
    );
}
