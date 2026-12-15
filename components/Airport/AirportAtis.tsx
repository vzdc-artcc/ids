'use client';
import React from 'react';
import {Box, CircularProgress, Divider, Grid, Stack, Tooltip, Typography} from "@mui/material";
import {useMetar} from "@/components/Providers/MetarProvider";
import {useTrainingMode} from "@/components/Providers/TrainingModeProvider";
import {useAtis} from "@/hooks/useAtis";
import {useMessageOnChange} from "@/hooks/useMessageOnChange";
import {useServerState} from "@/hooks/useServerState";
import {useSocketEvent} from "@/hooks/useSocketEvent";
import {getMetarColor, getWindAndAltimeter} from "@/lib/metar";

export default function AirportAtis({icao, small, atisIntegrationDisabled}: {
    icao: string,
    small?: boolean,
    atisIntegrationDisabled: boolean,
}) {

    const trainingMode = useTrainingMode();
    const metar = useMetar(icao, !trainingMode);
    const {combined, departure, arrival, loaded: atisLoaded} = useAtis(icao);
    const [atisDisabled, setAtisDisabled] = useServerState(atisIntegrationDisabled);

    useSocketEvent(`${icao}-vatis-integration`, (enabled: boolean) => {
        if (trainingMode) return;
        setAtisDisabled(!enabled);
    });

    useMessageOnChange({disabled: atisDisabled}, ([{to}]) => [{
        text: `${icao} AUTO FLOW ${to ? 'OFF' : 'ON'}`,
        priority: 'low',
    }]);

    const letters = {
        'ATIS': combined?.atisLetter,
        'DEP ATIS': departure?.atisLetter,
        'ARR ATIS': arrival?.atisLetter,
    };
    const knownLetters = Object.fromEntries(Object.entries(letters).filter(([, letter]) => letter && letter !== '-'));

    useMessageOnChange(atisLoaded ? knownLetters : undefined, (changes) => changes
        .filter(({to}) => to)
        .map(({key, to}) => ({text: `${icao} ${key} ${to}`, priority: 'medium'})));

    const loading = !metar && !trainingMode;
    const online = !!(combined || departure || arrival);
    const metarColor = getMetarColor(metar || '');
    const {wind, altimeter} = getWindAndAltimeter(metar || '');

    if (small) {
        return (
            <>
                <Grid size={1} sx={{border: 1,}}>
                    <Tooltip title={atisDisabled ? 'vATIS Integration Disabled.  Enable it in airport settings.' : ''}>
                        <Typography variant="h6" textAlign="center"
                                    color={atisDisabled ? 'orange' : undefined}>{icao}</Typography>
                    </Tooltip>
                </Grid>
                <Grid size={1} sx={{border: 1, borderColor: metarColor,}}>
                    {loading ?
                        <Stack direction="column" justifyContent="center" alignItems="center">
                            <CircularProgress size={25}/>
                        </Stack> :
                        <Tooltip title={metar} arrow>
                            <Box>
                                {(combined || !online) &&
                                    <Typography variant="h5" textAlign="center" color={metarColor}
                                                fontWeight="bold">{combined?.atisLetter || '-'}</Typography>}
                                {!combined && online && <Typography variant="h6">
                                    <span style={{color: 'green'}}>{departure?.atisLetter || '-'}</span>
                                    /
                                    <span style={{color: 'red'}}>{arrival?.atisLetter || '-'}</span>
                                </Typography>}
                            </Box>
                        </Tooltip>}
                </Grid>
                <WindAndAltimeterCells wind={wind} altimeter={altimeter}/>
            </>
        );
    }

    return (
        <>
            <Grid size={2} sx={{border: 1, height: 200,}}>
                <Typography variant="h3" textAlign="center">{icao}</Typography>
                {atisDisabled &&
                    <Typography textAlign="center" color="orange" fontWeight="bold">AUTO FLOW DISABLED</Typography>}
                {loading &&
                    <Stack direction="column" alignItems="center">
                        <CircularProgress size={80}/>
                        <Typography variant="subtitle2" textAlign="center">Loading METAR</Typography>
                    </Stack>}
            </Grid>
            <Grid size={1} sx={{border: 6, borderColor: metarColor, height: 200,}}>
                {(combined || !online) &&
                    <Typography variant="h1" textAlign="center" color={metarColor}
                                fontWeight="bold">{combined?.atisLetter || '-'}</Typography>}
                {departure && <Typography variant="h3" textAlign="center" color="green"
                                          fontWeight="bold">{departure.atisLetter}</Typography>}
                {arrival && <Typography variant="h3" textAlign="center" color="red"
                                        fontWeight="bold">{arrival.atisLetter}</Typography>}
                <Typography variant="h6" textAlign="center">{wind}</Typography>
                <Typography variant="h6" textAlign="center"
                            sx={{textDecoration: 'underline', textDecorationColor: 'orange',}}>{altimeter}</Typography>
            </Grid>
            <Grid size={6} sx={{border: 1, height: 200, overflowY: 'auto',}}>
                <Typography variant="h6" color={metarColor}>{metar}</Typography>
                <Divider/>
                {!online && <Typography variant="subtitle2">ATIS NOT AVAILABLE.</Typography>}
                {combined && <Typography
                    variant="subtitle2">{combined.airportConditions} NOTAMS {combined.notams}</Typography>}
                {!combined && departure && <Typography variant="subtitle2"
                                                       color="green">{departure.airportConditions} NOTAMS {departure.notams}</Typography>}
                {!combined && arrival && <Typography variant="subtitle2"
                                                     color="red">{arrival.airportConditions} NOTAMS {arrival.notams}</Typography>}
            </Grid>
        </>
    );
}

export function WindAndAltimeterCells({wind, altimeter}: { wind: string, altimeter: string }) {
    return (
        <>
            <Grid size={2} sx={{border: 1,}}>
                <Typography textAlign="center" variant="h6">{wind}</Typography>
            </Grid>
            <Grid size={1} sx={{border: 1,}}>
                <Typography textAlign="center" variant="h6"
                            sx={{
                                textDecoration: 'underline',
                                textDecorationColor: 'orange',
                            }}>{altimeter}</Typography>
            </Grid>
        </>
    );
}
