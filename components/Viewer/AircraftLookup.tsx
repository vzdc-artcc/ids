'use client';
import React, {useState} from 'react';
import {Box, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography} from "@mui/material";
import {searchAircraftTypes} from "@/actions/aircraft";
import {useDebounced} from "@/hooks/useDebounced";
import {useServerQuery} from "@/hooks/useServerQuery";
import type {AircraftType} from "@/types";

// What separates aircraft comes first, and the name fills the rest of the line.
const COLUMNS = [
    {label: 'TYPE'},
    {label: 'CWT', title: 'Wake category, A to I'},
    {label: 'WEIGHT', title: 'FAA weight class. SMALL+ is over 12,500 lb'},
    {label: 'SRS', title: 'Same runway separation category'},
    {label: 'LAHSO', title: 'Land and hold short group'},
    {label: 'ENGINES'},
    {label: 'NAME'},
];

const cellSx = {px: 1, py: 0.5, whiteSpace: 'nowrap',};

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
                            {COLUMNS.map(({label, title}) => <TableCell key={label} title={title} sx={cellSx}>{label}</TableCell>)}
                        </TableRow>
                    </TableHead>
                    <TableBody>
                        {data.results.map((aircraft) => <AircraftRow key={aircraft.designator} aircraft={aircraft}/>)}
                    </TableBody>
                </Table>
            </TableContainer>}
            {query && data && data.total > data.results.length && <Typography variant="caption">
                First {data.results.length} of {data.total}. Type more to narrow.
            </Typography>}
            <Typography variant="caption" color="text.secondary" component="p" sx={{mt: 1,}}>
                Source: FAA Order JO 7360.1K (06/12/2025)
            </Typography>
        </Box>
    );
}

function AircraftRow({aircraft}: { aircraft: AircraftType }) {

    const {designator, aircraftClass, engines, weight, cwt, icaoWake, srs, lahso, singlePilotMilitaryJet, models} = aircraft;
    const tags = [
        aircraftClass !== 'Fixed-wing' && aircraftClass.toUpperCase(),
        singlePilotMilitaryJet && 'SINGLE-PILOT MIL',
    ].filter(Boolean).join(' · ');

    return (
        <TableRow hover>
            <TableCell sx={{...cellSx, fontSize: 16, fontWeight: 'bold',}}>{designator}</TableCell>
            <TableCell sx={{...cellSx, fontSize: 16, fontWeight: 'bold', color: 'cyan',}}>{cwt || '-'}</TableCell>
            <TableCell title={icaoWake && `ICAO wake: ${icaoWake.toUpperCase()}`}
                       sx={{...cellSx, color: weight === 'HEAVY' || weight === 'SUPER' ? 'orange' : undefined,}}>{weight || '-'}</TableCell>
            <TableCell sx={cellSx}>{srs || '-'}</TableCell>
            <TableCell sx={cellSx}>{lahso || '-'}</TableCell>
            <TableCell sx={cellSx}>{engines || '-'}</TableCell>
            {/* No width of its own, so a long name is cut and every aircraft stays on one line. */}
            <TableCell title={models.join('\n')} sx={{...cellSx, width: '100%', maxWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis',}}>
                {tags && <Typography component="span" variant="caption" color="gold">{tags} </Typography>}
                {models[0]}
                {models.length > 1 && <Typography component="span" variant="caption" color="text.secondary"> +{models.length - 1}</Typography>}
            </TableCell>
        </TableRow>
    );
}
