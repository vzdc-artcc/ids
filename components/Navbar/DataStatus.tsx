'use client';
import React from 'react';
import {Box} from "@mui/material";
import {Circle} from "@mui/icons-material";
import {
    useOisStatus,
    useRealtimeConnected,
    useVatsimFeed,
    useVnasCheckedAt
} from "@/components/Providers/RealtimeProvider";
import {StatusLine} from "@/components/Navbar/StatusSection";
import {useNow} from "@/hooks/useNow";
import {OIS_PROBLEM_TEXT, OisProblem} from "@/types";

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

/** Problems that pass by themselves. */
const MINOR_OIS_PROBLEMS: OisProblem[] = ['LIMIT', 'TIMEOUT'];

/** Whether release times come from OIS. `enabled` is false when this IDS has no token, or is for training. */
export function OisStatusLine({enabled}: { enabled: boolean }) {

    const status = useOisStatus();

    if (!enabled) {
        return <DataLine name="OIS" value="OFF" color="gray" title="This IDS gets no release times from OIS."/>;
    }
    if (!status) {
        return <DataLine name="OIS" value="NO DATA" color="red" title="The websocket server has not reported on OIS."/>;
    }
    if (status.problem) {
        return <DataLine name="OIS" value={status.problem} color={MINOR_OIS_PROBLEMS.includes(status.problem) ? 'orange' : 'red'}
                         title={`OIS ${OIS_PROBLEM_TEXT[status.problem]}. ${status.problem === 'SYNC' ? 'New requests still get times.' : 'Release requests wait for the TMU.'}`}/>;
    }
    if (!status.connected) {
        return <DataLine name="OIS" value="SLOW" color="orange"
                         title="Release times work, but changes made in OIS take up to a minute to show."/>;
    }
    return <DataLine name="OIS" value="ON" color="limegreen" title="Release times come from OIS."/>;
}

function AgeLine({name, timestamp}: { name: string, timestamp?: string }) {

    const now = useNow();
    const age = timestamp && now !== null
        ? Math.max(0, Math.floor((now - new Date(timestamp).getTime()) / 1000))
        : undefined;

    return <DataLine name={name} value={age === undefined ? 'NO DATA' : `${age}s`} color={getAgeColor(age)}/>;
}

function DataLine({name, value, color, title}: { name: string, value: string, color: string, title?: string }) {
    return (
        <StatusLine title={title}>
            <Circle sx={{fontSize: 8, color,}}/>
            {name}
            {/* Wide enough for every value, so that nothing moves while the seconds count. */}
            <Box component="span" sx={{color, ml: 'auto', minWidth: 56, textAlign: 'right', fontVariantNumeric: 'tabular-nums',}}>
                {value}
            </Box>
        </StatusLine>
    );
}
