import React from 'react';
import {Grid, Typography} from "@mui/material";
import {useTrainingMode} from "@/components/Providers/TrainingModeProvider";
import {getColor} from "@/lib/facilityColor";
import {formatFrequency, getPositionKey, getPositionLevel} from "@/lib/vnas";
import type {VnasPosition} from "@/types";

export default function OnlineControllers({title, positions}: {
    title: string,
    positions: VnasPosition[],
}) {

    const trainingMode = useTrainingMode();

    return (
        <Grid size={2} sx={{border: 1, height: 250, overflow: 'auto',}}>
            <Typography variant="h6">{title}</Typography>
            {trainingMode ?
                <Typography color="gray">DISABLED FOR TRAINING</Typography> :
                positions.map((position) => (
                    <Typography key={getPositionKey(position)} color={getColor(getPositionLevel(position))}
                                title={position.callsign}>
                        <b>{position.name}</b> {formatFrequency(position)}
                        {position.coveredBy && <Typography component="span" variant="caption"
                                                           color="text.secondary"> ({position.coveredBy})</Typography>}
                    </Typography>
                ))}
        </Grid>
    );
}
