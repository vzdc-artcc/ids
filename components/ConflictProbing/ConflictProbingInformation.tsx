'use client';
import React, {useState} from 'react';
import ConflictProbingMap, {MapOptions} from "@/components/ConflictProbing/ConflictProbingMap";
import {Box, Card, CardContent, CircularProgress, Grid, Typography} from "@mui/material";
import ConflictProbingMapConfig from "@/components/ConflictProbing/ConflictProbingMapConfig";
import AlertsWindow from "@/components/ConflictProbing/AlertsWindow";
import ConflictProbingConfig from "@/components/ConflictProbing/ConflictProbingConfig";
import {fetchConflictProbingConfig, fetchConflictProbingData} from "@/actions/conflictProbing";
import {useServerQuery} from "@/hooks/useServerQuery";
import {useConflictProbingBoundary} from "@/hooks/useConflictProbingBoundary";

export default function ConflictProbingInformation() {
    const {data: config} = useServerQuery('conflict-probing-config', fetchConflictProbingConfig);
    const {boundary, settled} = useConflictProbingBoundary();
    const {data} = useServerQuery('conflict-probing-data', fetchConflictProbingData, {interval: 5000});
    const [mapOptions, setMapOptions] = useState<MapOptions>({
        showAlertsOnly: false,
        showPredictions: false,
        showNonAlertDatablocks: false,
        showCurrentFlightLevel: false,
        showFlightPlanAltitude: false,
        showVerticalSpeed: false,
        showGroundSpeed: false,
        showNextWaypoint: false,
    });

    if (!config || !data || !settled) {
        return (
            <Card sx={{mt: 4,}}>
                <CardContent sx={{textAlign: "center",}}>
                    <CircularProgress size={100}/>
                    <Typography sx={{mt: 2,}}>Loading Conflict Probing System. This might take a few
                        seconds.</Typography>
                </CardContent>
            </Card>
        );
    }

    const high = boundary?.features.find(({properties}) => properties.structure === 'HIGH')?.properties;

    return (
        <Box sx={{position: 'relative'}}>
            <Box sx={{height: '60vh',}}>
                <ConflictProbingMap alerts={data.alerts} nonAlerts={data.non_alerts} boundary={boundary}
                                    mapOptions={mapOptions}/>
            </Box>
            {!boundary && <Typography variant="caption" color="orange" component="p">
                The boundary could not be loaded. Only aircraft inside of it are shown.
            </Typography>}
            {high?.floor_ft && <Typography variant="caption" component="p">
                {high.artcc} boundary: solid at and above FL{high.floor_ft / 100}, dashed below.
            </Typography>}
            <Typography variant="caption">&copy; {new Date().getFullYear()} Virtual Washington ARTCC (vzdc.org). All
                rights reserved.</Typography>
            <Grid container columns={2} spacing={2} sx={{mt: 2,}}>
                <Grid size={1}>
                    <ConflictProbingMapConfig config={mapOptions} onChange={setMapOptions}/>
                </Grid>
                <Grid size={1}>
                    <AlertsWindow alerts={data.alerts}/>
                </Grid>
                <Grid size={2}>
                    <ConflictProbingConfig config={config}/>
                </Grid>
            </Grid>
        </Box>

    );
}
