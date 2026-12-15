// deprecated
'use client';
import React, {useState} from 'react';
import {fetchAllAirspaceDiagrams} from "@/actions/airspace";
import {Autocomplete, Box, Stack, TextField} from "@mui/material";
import Image from "next/image";
import {useServerQuery} from "@/hooks/useServerQuery";

type AirspaceDiagram = Awaited<ReturnType<typeof fetchAllAirspaceDiagrams>>[number];

const getLabel = ({airport, sector, name}: AirspaceDiagram) =>
    airport ? `${airport.icao} - ${name}` : `${sector?.radar.facilityId} - ${sector?.identifier} - ${name}`;

// Airports first, then sectors.
const compareDiagrams = (a: AirspaceDiagram, b: AirspaceDiagram) =>
    Number(!a.airport) - Number(!b.airport) || getLabel(a).localeCompare(getLabel(b));

export default function Airspace() {

    const {data: airspaces = []} = useServerQuery('airspace-diagrams', fetchAllAirspaceDiagrams);
    const [selectedAirspace, setSelectedAirspace] = useState<AirspaceDiagram | null>(null);

    return (
        <Stack direction="column" spacing={2} sx={{mx: 4,}}>
            <Autocomplete
                options={[...airspaces].sort(compareDiagrams)}
                getOptionLabel={getLabel}
                value={selectedAirspace}
                onChange={(event, newValue) => setSelectedAirspace(newValue)}
                renderInput={(params) => <TextField {...params} label="Select Airspace" variant="outlined"/>}
            />
            <Box sx={{
                position: 'relative',
                width: '100%',
                minHeight: 400,
                display: 'flex',
                justifyContent: 'center',
                alignItems: 'center'
            }}>
                {selectedAirspace &&
                    <Image src={`https://utfs.io/f/${selectedAirspace.key}`} alt={selectedAirspace.name} fill
                           style={{objectFit: 'contain'}}/>}
            </Box>
        </Stack>
    );
}
