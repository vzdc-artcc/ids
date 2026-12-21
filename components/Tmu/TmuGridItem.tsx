'use client';
import React from 'react';
import {Box, Grid, Typography} from "@mui/material";
import MessageQueue from "@/components/Message/MessageQueue";
import {useMessageOnChange} from "@/hooks/useMessageOnChange";
import {useSigmets} from "@/hooks/useSigmets";
import {describeNewSigmets} from "@/lib/sigmet";

/** The message queue, with the TMU notices under it when they are given as children. */
export default function TmuGridItem({big, children}: {
    big?: boolean,
    children?: React.ReactNode,
}) {

    const sigmets = useSigmets();
    useMessageOnChange(
        sigmets && Object.fromEntries(sigmets.filter(({region}) => region === 'Eastern').map((sigmet) => [sigmet.id, sigmet])),
        describeNewSigmets,
    );

    return (
        <Grid size={big ? 4 : 3} height={250} sx={{border: 1, display: 'flex', flexDirection: 'column',}}>
            <MessageQueue/>
            {children && <Box sx={{flexShrink: 0, maxHeight: '40%', overflowY: 'auto', borderTop: 1,}}>
                <Typography variant="h6">TMU</Typography>
                {children}
            </Box>}
        </Grid>
    );
}
