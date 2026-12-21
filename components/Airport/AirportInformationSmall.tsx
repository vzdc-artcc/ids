import React from 'react';
import {Airport, AirportRunway} from "@/generated/prisma/client";
import {Grid} from "@mui/material";
import AirportAtis from "@/components/Airport/AirportAtis";
import AirportFlowGridItem from "@/components/Airport/AirportFlowGridItem";
import AirportLocalInformation from "@/components/Airport/AirportLocalInformation";

export default function AirportInformationSmall({airport, runways, height}: {
    airport: Airport,
    runways: AirportRunway[],
    height: number | string,
}) {
    return (
        // A minimum, not a fixed height: runways that wrap make the row taller instead of covering the next one.
        <Grid container columns={10} sx={{minHeight: height,}}>
            <AirportAtis icao={airport.icao} small atisIntegrationDisabled={airport.disableAutoAtis}/>
            <AirportFlowGridItem airport={airport} runways={runways} small/>
            <AirportLocalInformation airport={airport} small/>
        </Grid>
    );
}
