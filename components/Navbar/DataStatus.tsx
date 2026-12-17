'use client';
import React from 'react';
import {Box} from "@mui/material";
import {Circle} from "@mui/icons-material";
import {useRealtimeConnected, useVatsimFeed} from "@/components/Providers/RealtimeProvider";
import {StatusLine} from "@/components/Navbar/StatusSection";
import {useNow} from "@/hooks/useNow";

const getAgeColor = (seconds?: number) => {
    if (seconds === undefined || seconds > 120) return 'red';
    return seconds > 60 ? 'orange' : 'limegreen';
}

/** How old the VATSIM data is, and whether changes by others show up by themselves. */
export default function DataStatus() {

    const connected = useRealtimeConnected();
    const feed = useVatsimFeed();
    const now = useNow();
    const age = feed && now !== null
        ? Math.max(0, Math.floor((now - new Date(feed.general.update_timestamp).getTime()) / 1000))
        : undefined;

    return (
        <>
            <DataLine name="VATSIM" value={age === undefined ? 'NO DATA' : `${age}s`} color={getAgeColor(age)}/>
            <DataLine name="REALTIME" value={connected ? 'ON' : 'OFF'} color={connected ? 'limegreen' : 'red'}/>
        </>
    );
}

function DataLine({name, value, color}: { name: string, value: string, color: string }) {
    return (
        <StatusLine>
            <Circle sx={{fontSize: 8, color,}}/>
            {name}
            {/* Wide enough for every value, so that nothing moves while the seconds count. */}
            <Box component="span" sx={{color, ml: 'auto', minWidth: 56, textAlign: 'right', fontVariantNumeric: 'tabular-nums',}}>
                {value}
            </Box>
        </StatusLine>
    );
}
