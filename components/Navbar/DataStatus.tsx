'use client';
import React from 'react';
import {Box} from "@mui/material";
import {Circle} from "@mui/icons-material";
import {useRealtimeConnected, useVatsimFeed, useVnasCheckedAt} from "@/components/Providers/RealtimeProvider";
import {StatusLine} from "@/components/Navbar/StatusSection";
import {useNow} from "@/hooks/useNow";

const getAgeColor = (seconds?: number) => {
    if (seconds === undefined || seconds > 120) return 'red';
    return seconds > 60 ? 'orange' : 'limegreen';
}

/** How old the VATSIM and vNAS data is. */
export default function DataStatus() {

    const vatsimTimestamp = useVatsimFeed()?.general.update_timestamp;
    // The timestamp in the vNAS data stays the same until a controller changes something, so it says nothing about its age.
    const vnasTimestamp = useVnasCheckedAt();

    return (
        <>
            <AgeLine name="VATSIM" timestamp={vatsimTimestamp}/>
            <AgeLine name="VNAS" timestamp={vnasTimestamp}/>
        </>
    );
}

/** Whether changes by others show up by themselves. */
export function RealtimeStatus() {

    const connected = useRealtimeConnected();

    return <DataLine name="REALTIME" value={connected ? 'ON' : 'OFF'} color={connected ? 'limegreen' : 'red'}/>;
}

function AgeLine({name, timestamp}: { name: string, timestamp?: string }) {

    const now = useNow();
    const age = timestamp && now !== null
        ? Math.max(0, Math.floor((now - new Date(timestamp).getTime()) / 1000))
        : undefined;

    return <DataLine name={name} value={age === undefined ? 'NO DATA' : `${age}s`} color={getAgeColor(age)}/>;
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
