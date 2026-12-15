'use client';
import React from 'react';
import {Box, Typography} from "@mui/material";
import {useRealtimeConnected} from "@/components/Providers/RealtimeProvider";

export default function RealtimeStatus() {

    const connected = useRealtimeConnected();

    return (
        <Box sx={{ml: 4, p: 0.5, border: 1,}}>
            <Typography color={connected ? 'limegreen' : 'red'}
                        sx={{textDecoration: connected ? 'none' : 'line-through',}}>IDS REALTIME DATA</Typography>
        </Box>
    );
}
