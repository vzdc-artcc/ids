import React from 'react';
import {Grid, Typography} from "@mui/material";
import {useTrainingMode} from "@/components/Providers/TrainingModeProvider";
import {getColor} from "@/lib/facilityColor";
import {VatsimController} from "@/types";

export default function OnlineControllers({title, controllers}: { title: string, controllers: VatsimController[] }) {

    const trainingMode = useTrainingMode();

    return (
        <Grid size={2} sx={{border: 1, height: 250, overflow: 'auto',}}>
            <Typography variant="h6">{title}</Typography>
            {trainingMode ?
                <Typography color="gray">DISABLED FOR TRAINING</Typography> :
                controllers.map((controller) => (
                    <Typography key={controller.callsign} color={getColor(controller.facility)}>
                        <b>{controller.callsign}</b> {'--->'} {controller.frequency}
                    </Typography>
                ))}
        </Grid>
    );
}
