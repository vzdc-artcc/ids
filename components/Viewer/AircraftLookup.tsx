'use client';
import React, {useState} from 'react';
import {Box, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography} from "@mui/material";
import {searchAircraftTypes} from "@/actions/aircraft";
import {useDebounced} from "@/hooks/useDebounced";
import {useServerQuery} from "@/hooks/useServerQuery";
import type {AircraftType} from "@/types";

const COLUMNS = [
    {label: 'TYPE', title: 'Aircraft type designator'},
    {label: 'NAME'},
    {label: 'ENGINES'},
    {label: 'CWT', title: 'Consolidated wake turbulence category (A to I)'},
    {label: 'WEIGHT', title: 'FAA weight class. SMALL+ is more than 12,500 lb.'},
    {label: 'ICAO WAKE', title: 'ICAO wake turbulence category'},
    {label: 'SRS', title: 'Same runway separation category'},
    {label: 'LAHSO', title: 'Land and hold short operations group'},
];

export default function AircraftLookup() {

    const [input, setInput] = useState('');
    const query = useDebounced(input.trim().toUpperCase());
    const {data, failed} = useServerQuery(`aircraft-${query}`, () => searchAircraftTypes(query), {
        enabled: query.length > 0,
    });

    return (
        <Box>
            <Typography variant="h6" gutterBottom>Aircraft Type Lookup</Typography>
            <TextField size="small" variant="filled" label="Type or name" placeholder="Ex. B738, caravan, boeing 757"
                       fullWidth value={input} onChange={(e) => setInput(e.target.value)}/>
            {failed && <Typography color="red">Could not load aircraft types.</Typography>}
            {query && data?.total === 0 && <Typography variant="caption">No aircraft type matches &#39;{query}&#39;.</Typography>}
            {query && data && data.total > 0 && <TableContainer>
                <Table size="small">
                    <TableHead>
                        <TableRow>
                            {COLUMNS.map(({label, title}) => <TableCell key={label} title={title}>{label}</TableCell>)}
                        </TableRow>
                    </TableHead>
                    <TableBody>
                        {data.results.map((aircraft) => <AircraftRow key={aircraft.designator} aircraft={aircraft}/>)}
                    </TableBody>
                </Table>
            </TableContainer>}
            {query && data && data.total > data.results.length && <Typography variant="caption">
                Showing {data.results.length} of {data.total}. Type more to narrow it down.
            </Typography>}
            <Typography variant="caption" color="text.secondary" component="p" sx={{mt: 1,}}>
                Source: FAA Order JO 7360.1K (06/12/2025)
            </Typography>
        </Box>
    );
}

function AircraftRow({aircraft}: { aircraft: AircraftType }) {

    const {designator, aircraftClass, engines, weight, cwt, icaoWake, srs, lahso, singlePilotMilitaryJet, models} = aircraft;
    const [name, ...otherNames] = models;
    const details = [
        aircraftClass !== 'Fixed-wing' && aircraftClass.toUpperCase(),
        singlePilotMilitaryJet && 'SINGLE-PILOT MILITARY JET',
        otherNames.length > 0 && `+${otherNames.length} MORE`,
    ].filter(Boolean).join(' · ');

    return (
        <TableRow hover>
            <TableCell sx={{fontWeight: 'bold',}}>{designator}</TableCell>
            <TableCell title={otherNames.length > 0 ? models.join('\n') : undefined}>
                {name} <Typography component="span" variant="caption" color="text.secondary">{details}</Typography>
            </TableCell>
            <TableCell sx={{whiteSpace: 'nowrap',}}>{engines || '-'}</TableCell>
            <TableCell sx={{fontWeight: 'bold', color: 'cyan',}}>{cwt || '-'}</TableCell>
            <TableCell sx={{color: weight === 'HEAVY' || weight === 'SUPER' ? 'orange' : undefined,}}>{weight || '-'}</TableCell>
            <TableCell>{icaoWake.toUpperCase() || '-'}</TableCell>
            <TableCell>{srs || '-'}</TableCell>
            <TableCell>{lahso || '-'}</TableCell>
        </TableRow>
    );
}
