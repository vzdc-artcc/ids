'use client';
import React from 'react';
import {Grid, Tooltip, Typography} from "@mui/material";
import {Airport} from "@/generated/prisma/client";
import OnlineControllers from "@/components/Airport/OnlineControllers";
import {useVatsimFeed} from "@/components/Providers/RealtimeProvider";
import {useTrainingMode} from "@/components/Providers/TrainingModeProvider";
import {useMessageOnChange} from "@/hooks/useMessageOnChange";
import {useServerState} from "@/hooks/useServerState";
import {useSocketEvent} from "@/hooks/useSocketEvent";
import {getColor} from "@/lib/facilityColor";
import {findControllers} from "@/lib/vatsim";

export default function AirportLocalInformation({airport, small}: { airport: Airport, small?: boolean, }) {

    const trainingMode = useTrainingMode();
    // Sorted by facility, so the last one is the highest position online.
    const controllers = findControllers(useVatsimFeed(), (c) =>
        c.callsign.startsWith(airport.iata) && c.facility > 0 && c.facility < 5);
    const [localSplit, setLocalSplit] = useServerState(airport.localSplit);

    useSocketEvent(`${airport.facilityId}-lcl-split`, (updatedSplit: string[]) => setLocalSplit(updatedSplit));

    useMessageOnChange({localSplit}, ([{to}]) => [{
        text: `${airport.icao} LCL SPLIT ${to?.length ? 'CHANGED' : 'CLEARED'}`,
        priority: 'low',
    }]);

    if (small) {
        const highest = trainingMode ? undefined : controllers.at(-1);
        const position = trainingMode ? '' : `${highest?.callsign.slice(-3) || 'CLSD'}/`;
        const frequency = localSplit.length > 0 ? 'SPLIT' : highest?.frequency || (trainingMode ? '' : 'CTAF');

        return (
            <Grid size={2} sx={{border: 1,}}>
                <Tooltip title={<div style={{whiteSpace: 'pre-line'}}>{localSplit.join('\n')}</div>}>
                    <Typography variant="h6" textAlign="center"
                                color={getColor(highest?.facility || 0)}>{position}{frequency}</Typography>
                </Tooltip>
            </Grid>
        );
    }

    return (
        <>
            <OnlineControllers title="LCL ONLINE" controllers={controllers}/>
            <Grid size={2} sx={{border: 1, height: 250, overflow: 'auto',}}>
                <Typography variant="h6">LCL SPLIT</Typography>
                {localSplit.length > 0 &&
                    <Typography color="hotpink" fontWeight="bold">{airport.facilityId}</Typography>}
                {localSplit.map((s, idx) => (
                    <Typography key={idx}>{s}</Typography>
                ))}
            </Grid>
        </>
    );
}
