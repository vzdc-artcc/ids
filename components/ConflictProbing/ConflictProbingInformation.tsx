'use client';
import React, {useMemo, useState} from 'react';
import ConflictProbingMap, {MapOptions} from "@/components/ConflictProbing/ConflictProbingMap";
import {Box, Card, CardContent, CircularProgress, Grid, Typography} from "@mui/material";
import ConflictProbingMapConfig from "@/components/ConflictProbing/ConflictProbingMapConfig";
import AlertsWindow from "@/components/ConflictProbing/AlertsWindow";
import ConflictProbingConfig from "@/components/ConflictProbing/ConflictProbingConfig";
import {fetchConflictProbingConfig, fetchConflictProbingData} from "@/actions/conflictProbing";
import {useServerQuery} from "@/hooks/useServerQuery";
import {useAcknowledgments} from "@/hooks/useAcknowledgments";
import {useConflictFocus} from "@/hooks/useConflictFocus";
import {toConflictAlerts} from "@/lib/conflicts";
import {useConflictProbingBoundary} from "@/hooks/useConflictProbingBoundary";

export default function ConflictProbingInformation() {
    const {data: config} = useServerQuery('conflict-probing-config', fetchConflictProbingConfig);
    const {boundary, settled} = useConflictProbingBoundary();
    const {data, failed} = useServerQuery('conflict-probing-data', fetchConflictProbingData, {interval: 5000});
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

    const alerts = useMemo(() => data && toConflictAlerts(data.alerts), [data]);
    const {pairs, toggle} = useAcknowledgments(alerts, (data?.timestamp ?? 0) * 1000);

    const {focused, setFocus} = useConflictFocus(pairs);

    if (!config || !data || !settled) {
        return (
            <Card sx={{mt: 4,}}>
                <CardContent sx={{textAlign: "center",}}>
                    <CircularProgress size={100}/>
                    <Typography sx={{mt: 2,}}>{failed
                        ? 'Conflict probing is unavailable. Trying again...'
                        : 'Loading Conflict Probing System. This might take a few seconds.'}</Typography>
                </CardContent>
            </Card>
        );
    }

    const high = boundary?.features.find(({properties}) => properties.structure === 'HIGH')?.properties;

    return (
        <Box sx={{position: 'relative'}}>
            <Box sx={{height: '60vh',}}>
                <ConflictProbingMap alerts={data.alerts} nonAlerts={data.non_alerts} boundary={boundary}
                                    mapOptions={mapOptions} pairs={pairs} focused={focused} onFocus={setFocus}/>
                {(failed || data.isOld) && <Typography variant="subtitle2" sx={{
                    position: 'absolute',
                    top: 8,
                    left: 8,
                    px: 1,
                    bgcolor: 'black',
                    color: 'orange',
                    pointerEvents: 'none',
                }}>OUT OF DATE: these positions and conflicts are old</Typography>}
            </Box>
            {!boundary && <Typography variant="caption" color="orange" component="p">
                The boundary could not be loaded. Only aircraft inside of it, and those in a conflict there, are shown.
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
                    <AlertsWindow alerts={data.alerts} nonAlerts={data.non_alerts} pairs={pairs}
                                  onToggle={toggle} focused={focused} onFocus={setFocus}/>
                </Grid>
                <Grid size={2}>
                    <ConflictProbingConfig config={config}/>
                </Grid>
            </Grid>
        </Box>

    );
}
