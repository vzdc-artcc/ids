'use client';
import React, {useState} from 'react';
import {Autocomplete, Grid, TextField} from "@mui/material";
import AirportCharts from "@/components/Airport/AirportCharts";

/** The charts of the current airport, or of any other airport the controller looks up. */
export default function AirportChartSelector({currentIcao, icaos}: {
    currentIcao: string,
    /** The ICAO codes offered in the list. Any other code can still be typed. */
    icaos: string[],
}) {

    const [selectedIcao, setSelectedIcao] = useState<string | null>(null);

    // Clearing the field goes back to the current airport.
    const icao = selectedIcao || currentIcao;

    return (
        <Grid size={7} sx={{border: 1, height: 250, overflow: 'auto',}}>
            <Autocomplete
                options={icaos}
                freeSolo
                value={icao}
                onChange={(event, newValue) => setSelectedIcao(newValue?.trim().toUpperCase() || null)}
                renderInput={(params) => <TextField {...params} size="small" label="Lookup Airport"
                                                    placeholder="Ex. KIAD, W29 (you must include the K for ICAO airports)"
                                                    variant="outlined"/>}
                sx={{mx: 2, mt: 1, mb: 1,}}
            />
            <AirportCharts icao={icao}/>
        </Grid>
    );
}
