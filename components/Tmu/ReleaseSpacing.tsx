'use client';
import React, {useState} from 'react';
import {Button, InputBase, Stack, Typography} from "@mui/material";
import {toast} from "react-toastify";
import {formatZuluDate} from "@/lib/date";
import {isReleaseExpired} from "@/lib/releaseRequest";
import {getNextReleaseTime, parseZuluTime} from "@/lib/releaseTime";

const boxStyle = {border: '1px solid gold', px: 0.5, height: 22, fontSize: 14,};

/** Releases the selected aircraft of a destination one after the other, with the same number of minutes in between. */
export default function ReleaseSpacing({count, lastRelease, now, onSpace}: {
    count: number,
    /** The last release of the aircraft that are not selected. */
    lastRelease?: Date,
    now: number,
    onSpace: (first: Date, minutes: number) => void,
}) {

    const [typedFirst, setTypedFirst] = useState<string>();
    const [every, setEvery] = useState('3');
    const minutes = /^\d{1,2}$/.test(every.trim()) ? Number(every) : null;
    const first = typedFirst ?? formatZuluDate(getNextReleaseTime(lastRelease, minutes ?? 0, now), true);

    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        const time = parseZuluTime(first, Date.now());
        if (!time) {
            toast.error(`"${first}" is not a time.`);
            return;
        }
        if (minutes === null) {
            toast.error(`"${every}" is not a number of minutes.`);
            return;
        }
        if (isReleaseExpired({releaseTime: time, condition: 'window'}, Date.now())) {
            toast.error(`${formatZuluDate(time, true)} has passed.`);
            return;
        }
        onSpace(time, minutes);
    }

    return (
        <Stack component="form" direction="row" spacing={1} alignItems="center" onSubmit={submit}
               sx={{py: 0.5, pl: 0.5, backgroundColor: '#333',}}>
            <Typography fontSize={14} fontWeight="bold">{count} SELECTED</Typography>
            <Typography fontSize={14}>FIRST</Typography>
            <InputBase value={first} onChange={(e) => setTypedFirst(e.target.value)}
                       inputProps={{'aria-label': 'First release time', autoComplete: 'off',}}
                       sx={{...boxStyle, width: 60,}}/>
            <Typography fontSize={14}>EVERY</Typography>
            <InputBase value={every} onChange={(e) => setEvery(e.target.value)}
                       inputProps={{'aria-label': 'Minutes between releases', inputMode: 'numeric', autoComplete: 'off',}}
                       sx={{...boxStyle, width: 36,}}/>
            <Typography fontSize={14}>MIN</Typography>
            <Button type="submit" variant="contained" color="success" size="small" sx={{py: 0,}}>Set</Button>
        </Stack>
    );
}
