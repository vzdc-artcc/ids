'use client';
import React, {useState} from 'react';
import {IconButton, Stack, Table, TableBody, TableCell, TableRow, TextField, Tooltip, Typography} from "@mui/material";
import {SwapHoriz} from "@mui/icons-material";
import {getAircraftType} from "@/actions/aircraft";
import {useDebounced} from "@/hooks/useDebounced";
import {useServerQuery} from "@/hooks/useServerQuery";
import {getSeparations} from "@/lib/separation";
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

    const separations = follower && leader ? getSeparations(follower, leader) : [];
    const withoutCategory = [follower, leader].filter((aircraft) => aircraft && !aircraft.cwt);

    return (
        <>
            <Typography variant="h6" gutterBottom>Separation</Typography>
            <Stack direction="row" spacing={1} alignItems="flex-start">
                <AircraftInput label="Aircraft" value={followerInput} onChange={setFollowerInput} aircraft={follower}/>
                <Typography variant="body2" fontWeight="bold" sx={{pt: 1.5,}}>BEHIND</Typography>
                <AircraftInput label="Aircraft ahead" value={leaderInput} onChange={setLeaderInput} aircraft={leader}/>
                <Tooltip title="Swap">
                    <IconButton aria-label="Swap aircraft" onClick={swap} sx={{mt: 0.5,}}><SwapHoriz/></IconButton>
                </Tooltip>
            </Stack>
            {follower && leader && withoutCategory.length > 0 && <Typography color="orange">
                No wake category for {withoutCategory.map((aircraft) => aircraft?.designator).join(' and ')}.
            </Typography>}
            {separations.length > 0 && <>
                <Table size="small" aria-label="Separation">
                    <TableBody>
                        {separations.map(({phase, required, wake, note}) => (
                            <TableRow key={phase} hover>
                                <TableCell sx={{py: 0.5, pl: 0,}}>
                                    {phase}
                                    <Typography variant="caption" color="text.secondary" component="p"
                                                lineHeight={1.3}>{note}</Typography>
                                </TableCell>
                                <TableCell align="right" sx={{
                                    py: 0.5,
                                    whiteSpace: 'nowrap',
                                    fontSize: 16,
                                    fontWeight: 'bold',
                                    color: wake ? 'orange' : undefined,
                                }}>{required}</TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
                <Typography variant="caption" color="text.secondary" component="p" sx={{mt: 1,}}>
                    <span style={{color: 'orange',}}>Orange</span> is for wake turbulence. Source: FAA Order JO
                    7110.65BB, Change 3 (07/09/2026), 3-9-6, 3-9-7, 3-10-3, and 5-5-4
                </Typography>
            </>}
        </>
    );
}

function AircraftInput({label, value, onChange, aircraft}: {
    label: string,
    value: string,
    onChange: (value: string) => void,
    aircraft: AircraftType | null | undefined,
}) {
    const description = aircraft === null
        ? 'Unknown type. Find it by name on this page.'
        : aircraft && `${aircraft.models[0]} · CWT ${aircraft.cwt || '-'} · ${aircraft.weight || '-'}`;

    return (
        <TextField size="small" variant="filled" label={label} value={value} error={aircraft === null}
                   helperText={description || ' '} sx={{flex: 1, minWidth: 0,}}
                   onChange={(e) => onChange(e.target.value.toUpperCase())}/>
    );
}
