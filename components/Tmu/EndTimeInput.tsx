'use client';
import React from 'react';
import {TextField} from "@mui/material";
import {parseEndTime} from "@/lib/ntml";

/** The zulu time when a notice ends. Empty if it has no end. */
export default function EndTimeInput({value, onChange, now}: {
    value: string,
    onChange: (value: string) => void,
    now: number | null,
}) {

    const endTime = now === null ? null : parseEndTime(value, now);
    const isOver = !!endTime && now !== null && endTime.getTime() <= now;

    return (
        <TextField variant="standard" color="warning" size="small" autoComplete="off" placeholder="HHMM"
                   label={isOver ? 'Expired' : 'Ends'} error={endTime === undefined || isOver} value={value}
                   onChange={(e) => onChange(e.target.value)} sx={{width: 64,}}/>
    );
}
