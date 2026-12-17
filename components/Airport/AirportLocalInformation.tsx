'use client';
import React from 'react';
import {Grid, Tooltip, Typography} from "@mui/material";
import {Airport} from "@/generated/prisma/client";
import OnlineControllers from "@/components/Airport/OnlineControllers";
import {useVnasFeed} from "@/components/Providers/RealtimeProvider";
import {useTrainingMode} from "@/components/Providers/TrainingModeProvider";
import {useMessageOnChange} from "@/hooks/useMessageOnChange";
import {useServerState} from "@/hooks/useServerState";
import {useSocketEvent} from "@/hooks/useSocketEvent";
import {getColor} from "@/lib/facilityColor";
import {findPositions, formatFrequency, getPositionLevel, isLocalPosition} from "@/lib/vnas";

export default function AirportLocalInformation({airport, small}: { airport: Airport, small?: boolean, }) {

    const trainingMode = useTrainingMode();
    // Sorted by level, so the last one is the highest position online.
    // The ID in vNAS is the ICAO code without the K.
    const positions = findPositions(useVnasFeed(), (position) =>
        position.facilityId === airport.icao.slice(1) && isLocalPosition(position));
    const [localSplit, setLocalSplit] = useServerState(airport.localSplit);

    useSocketEvent(`${airport.facilityId}-lcl-split`, (updatedSplit: string[]) => setLocalSplit(updatedSplit));

    useMessageOnChange({localSplit}, ([{to}]) => [{
        text: `${airport.icao} LCL SPLIT ${to?.length ? 'CHANGED' : 'CLEARED'}`,
        priority: 'low',
    }]);

    if (small) {
        const highest = trainingMode ? undefined : positions.at(-1);
        const position = trainingMode ? '' : `${highest?.defaultCallsign.slice(-3) || 'CLSD'}/`;
        const frequency = localSplit.length > 0 ? 'SPLIT' : highest ? formatFrequency(highest) : (trainingMode ? '' : 'CTAF');

        return (
            <Grid size={2} sx={{border: 1,}}>
                <Tooltip title={<div style={{whiteSpace: 'pre-line'}}>{localSplit.join('\n')}</div>}>
                    <Typography variant="h6" textAlign="center"
                                color={getColor(highest ? getPositionLevel(highest) : 0)}>{position}{frequency}</Typography>
                </Tooltip>
            </Grid>
        );
    }

    return (
        <>
            <OnlineControllers title="LCL ONLINE" positions={positions}/>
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
