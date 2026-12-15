'use client';
import React, {useState} from 'react';
import {Grid, TextField, Tooltip, Typography} from "@mui/material";
import {WindAndAltimeterCells} from "@/components/Airport/AirportAtis";
import {useMetar} from "@/components/Providers/MetarProvider";
import {getMetarColor, getWindAndAltimeter} from "@/lib/metar";

/** Shows the METAR of any airport the controller types in. */
export default function MetarLookup() {

    const [icao, setIcao] = useState('');
    const metar = useMetar(icao) || '';
    const metarColor = getMetarColor(metar);
    const {wind, altimeter} = getWindAndAltimeter(metar);

    return (
        <>
            <Grid size={1} sx={{border: 1,}}>
                <TextField variant="outlined" label="ICAO" size="small" value={icao} fullWidth
                           onChange={(e) => setIcao(e.target.value.toUpperCase())}/>
            </Grid>
            <Grid size={1} sx={{border: 1, borderColor: metarColor,}}>
                <Tooltip title={metar} arrow>
                    <Typography variant="h6" textAlign="center" color={metarColor} fontWeight="bold">METAR</Typography>
                </Tooltip>
            </Grid>
            <WindAndAltimeterCells wind={wind} altimeter={altimeter}/>
        </>
    );
}
