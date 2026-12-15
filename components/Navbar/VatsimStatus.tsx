'use client';
import React from 'react';
import {Box, Typography} from "@mui/material";
import {useVatsimFeed} from "@/components/Providers/RealtimeProvider";
import {useNow} from "@/hooks/useNow";

const getAgeColor = (seconds?: number) => {
    if (seconds === undefined || seconds > 120) return 'red';
    return seconds > 60 ? 'orange' : 'limegreen';
}

export default function VatsimStatus() {

    const feed = useVatsimFeed();
    const now = useNow();
    const age = feed && now !== null
        ? Math.max(0, Math.floor((now - new Date(feed.general.update_timestamp).getTime()) / 1000))
        : undefined;

    return (
        <Box sx={{ml: 4, p: 0.5, border: 1,}}>
            <Typography color={getAgeColor(age)}
                        sx={{textDecoration: age === undefined ? 'line-through' : 'none',}}>VATSIM DATA
                AGE: {age ?? 'XX'}s</Typography>
        </Box>
    );
}
