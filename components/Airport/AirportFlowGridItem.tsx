'use client';
import React from 'react';
import {Airport, AirportRunway} from "@/generated/prisma/client";
import {Divider, Grid, Stack, Typography} from "@mui/material";
import {useMessageOnChange} from "@/hooks/useMessageOnChange";
import {useServerState} from "@/hooks/useServerState";
import {useSocketEvent} from "@/hooks/useSocketEvent";

/** For example, ARR ILS/VIS 19C, ILS 19L. Sorted, because the order of the runways is not a change. */
const describeRunways = (label: string, runways: [identifier: string, types: string[]][]) =>
    runways.length === 0 ? [] : [`${label} ${runways.map(([identifier, types]) => `${types.join('/')} ${identifier}`).sort().join(', ')}`];

export default function AirportFlowGridItem({airport, runways: serverRunways, small}: {
    airport: Airport,
    runways: AirportRunway[],
    small?: boolean
}) {

    const [runways, setRunways] = useServerState(serverRunways);
    const departureRunways = runways.filter((runway) => runway.inUseDepartureTypes.length > 0);
    const arrivalRunways = runways.filter((runway) => runway.inUseApproachTypes.length > 0);

    useSocketEvent(`${airport.facilityId}-flow`, (updatedRunways: AirportRunway[]) => setRunways(updatedRunways));

    const flow = [
        ...describeRunways('ARR', arrivalRunways.map((r) => [r.runwayIdentifier, r.inUseApproachTypes])),
        ...describeRunways('DEP', departureRunways.map((r) => [r.runwayIdentifier, r.inUseDepartureTypes])),
    ].join(' ');

    useMessageOnChange({flow}, ([{to}]) => [{text: `${airport.icao} FLOW ${to || 'NONE'}`, priority: 'medium'}]);

    if (small) {
        return (
            <>
                <Grid size={3} sx={{border: 1,}}>
                    <Typography variant="h6" textAlign="center">
                        <span
                            style={{color: 'yellow',}}>{arrivalRunways.map((r) => r.runwayIdentifier).join(' ')}</span><span> / </span><span
                        style={{color: 'purple',}}>{departureRunways.map((r) => r.runwayIdentifier).join(' ')}</span>
                    </Typography>
                </Grid>
            </>
        )
    }

    return (
        <Grid size={3} sx={{border: 1,height: 200,}}>
            <Stack direction="column" spacing={1} sx={{color: 'yellow', height: '100%', overflow: 'auto',}}>
                {arrivalRunways.map(runway => (
                    <Typography key={runway.id} variant={arrivalRunways.length > 2 ? 'h6' : 'h4'}>
                        {runway.inUseApproachTypes.join('/')} <b>{runway.runwayIdentifier}</b>
                    </Typography>
                ))}
                <Divider/>
                {departureRunways.map(runway => (
                    <Typography key={runway.id} variant={departureRunways.length > 2 ? 'h6' : 'h4'} color="purple">
                        {runway.inUseDepartureTypes.join('/')} <b>{runway.runwayIdentifier}</b>
                    </Typography>
                ))}
            </Stack>
        </Grid>
    );
}
