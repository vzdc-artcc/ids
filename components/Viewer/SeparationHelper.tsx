'use client';
import React, {useState} from 'react';
import {IconButton, Stack, Table, TableBody, TableCell, TableRow, TextField, Tooltip, Typography} from "@mui/material";
import {SwapHoriz} from "@mui/icons-material";
import {getAircraftType} from "@/actions/aircraft";
import {useDebounced} from "@/hooks/useDebounced";
import {useServerQuery} from "@/hooks/useServerQuery";
import {getSeparations, Separation} from "@/lib/separation";
import type {AircraftType} from "@/types";

/** The aircraft with a typed designator. Null if there is none, undefined while typing or loading. */
const useAircraftType = (input: string) => {
    const designator = useDebounced(input.trim().toUpperCase());

    return useServerQuery(`aircraft-type-${designator}`, () => getAircraftType(designator), {
        enabled: designator.length >= 2,
    }).data;
}

/** Shows the minimum separation for one aircraft behind another in every phase of flight. */
export default function SeparationHelper() {

    const [followerInput, setFollowerInput] = useState('');
    const [leaderInput, setLeaderInput] = useState('');
    const follower = useAircraftType(followerInput);
    const leader = useAircraftType(leaderInput);

    const swap = () => {
        setFollowerInput(leaderInput);
        setLeaderInput(followerInput);
    };

    const groups = follower && leader ? getSeparations(follower, leader) : [];
    const withoutCategory = [follower, leader].filter((aircraft) => aircraft && !aircraft.cwt);

    return (
        <>
            <Typography variant="h6" gutterBottom>Separation</Typography>
            <Stack direction="row" spacing={1} alignItems="flex-start">
                <AircraftInput label="Trail" value={followerInput} onChange={setFollowerInput} aircraft={follower}/>
                <Typography variant="body2" fontWeight="bold" sx={{pt: 1.5,}}>BEHIND</Typography>
                <AircraftInput label="Lead" value={leaderInput} onChange={setLeaderInput} aircraft={leader}/>
                <Tooltip title="Swap">
                    <IconButton aria-label="Swap aircraft" onClick={swap} sx={{mt: 0.5,}}><SwapHoriz/></IconButton>
                </Tooltip>
            </Stack>
            {follower && leader && withoutCategory.length > 0 && <Typography color="orange">
                No wake category for {withoutCategory.map((aircraft) => aircraft?.designator).join(' and ')}.
            </Typography>}
            {groups.length > 0 && <>
                <Table size="small" aria-label="Separation">
                    {groups.map(({title, separations}) => (
                        <TableBody key={title}>
                            <TableRow>
                                <TableCell component="th" scope="rowgroup" colSpan={3} sx={{
                                    pt: 1, pb: 0.25, px: 0, fontSize: 11, color: 'text.secondary',
                                }}>{title}</TableCell>
                            </TableRow>
                            {separations.map((separation) => <SeparationRow key={separation.phase} {...separation}/>)}
                        </TableBody>
                    ))}
                </Table>
                <Typography variant="caption" color="text.secondary" component="p" sx={{mt: 1,}}
                            title="Paragraphs 3-9-6, 3-9-7, 3-10-3, and 5-5-4">
                    <span style={{color: 'orange',}}>Orange</span> = wake. Source: FAA Order JO 7110.65BB, Change 3 (07/09/2026)
                </Typography>
            </>}
        </>
    );
}

function SeparationRow({phase, required, wake, note}: Separation) {
    return (
        <TableRow hover>
            <TableCell sx={{py: 0.5, pl: 0, pr: 1, whiteSpace: 'nowrap', fontSize: 13,}}>{phase}</TableCell>
            <TableCell sx={{
                py: 0.5,
                px: 1,
                whiteSpace: 'nowrap',
                fontSize: 16,
                fontWeight: 'bold',
                color: wake ? 'orange' : required === 'NONE' ? 'text.secondary' : undefined,
            }}>{required}</TableCell>
            <TableCell sx={{py: 0.5, pl: 1, pr: 0, width: '100%', fontSize: 12, lineHeight: 1.3, color: 'text.secondary',}}>
                {note}
            </TableCell>
        </TableRow>
    );
}

function AircraftInput({label, value, onChange, aircraft}: {
    label: string,
    value: string,
    onChange: (value: string) => void,
    aircraft: AircraftType | null | undefined,
}) {
    const description = aircraft === null
        ? 'Unknown type'
        : aircraft && `CWT ${aircraft.cwt || '-'} · ${aircraft.weight || '-'} · ${aircraft.models[0]}`;

    return (
        <TextField size="small" variant="filled" label={label} value={value} error={aircraft === null}
                   helperText={description || ' '} slotProps={{formHelperText: {title: description, sx: {mx: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',}}}} sx={{flex: 1, minWidth: 0,}}
                   onChange={(e) => onChange(e.target.value.toUpperCase())}/>
    );
}
