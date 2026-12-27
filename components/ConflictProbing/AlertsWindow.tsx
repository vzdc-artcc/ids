import React from 'react';
import {Aircraft, AlertAircraft} from "@/types/conflict-probing";
import {Box, Card, CardContent, Typography} from "@mui/material";
import ConflictList from "@/components/ConflictProbing/ConflictList";
import StarRestriction from "@/components/ConflictProbing/StarRestriction";
import AcknowledgedConflicts from "@/components/ConflictProbing/AcknowledgedConflicts";
import {TRAFFIC_COLOR} from "@/lib/conflicts";
import type {SetFocus} from "@/hooks/useConflictFocus";
import type {ConflictPair} from "@/lib/conflicts";

export default function AlertsWindow({alerts, nonAlerts, pairs, onToggle, focused, onFocus}: {
    alerts: AlertAircraft[],
    nonAlerts: Aircraft[],
    pairs: ConflictPair[],
    onToggle: (pair: ConflictPair) => void,
    focused: ConflictPair[] | undefined,
    onFocus: SetFocus,
}) {

    const aboveAssigned = [...alerts, ...nonAlerts].filter((aircraft) => aircraft.above_assigned_altitude);

    const starDescents = nonAlerts.filter(({star_descent}) => star_descent);

    return (
        // A row that disappears under the pointer doesn't get its own event.
        <Card sx={{height: '100%'}} onPointerLeave={() => onFocus(undefined)}>
            <CardContent>
                <Typography variant="h6" gutterBottom>{alerts.length ? 'Conflicts' : 'No conflicts'}</Typography>
                <Box sx={{maxWidth: 420,}}>
                    <ConflictList pairs={pairs.filter(({acknowledged}) => !acknowledged)} onToggle={onToggle}
                                  focused={focused} onFocus={onFocus}/>
                </Box>
                <AcknowledgedConflicts pairs={pairs} onToggle={onToggle} onFocus={onFocus}/>
                <Box sx={{display: 'flex', flexWrap: 'wrap', gap: 2, mt: 2,}}>
                    {aboveAssigned.map((aircraft) => <AboveAssigned key={aircraft.callsign} aircraft={aircraft}/>)}
                    {starDescents.map((aircraft) => <StarDescentPicture key={aircraft.callsign} aircraft={aircraft}/>)}
                </Box>
            </CardContent>
        </Card>
    );
}

/** An arrow through the line of the assigned altitude. */
function AboveAssigned({aircraft: {callsign, altitude, cruising_altitude}}: { aircraft: Aircraft }) {
    const title = `${callsign} is above its assigned altitude`;
    return (
        <svg width={150} height={40} role="img" aria-label={title}>
            <title>{title}</title>
            <g stroke="#ffc107" strokeWidth={1.5} fill="none">
                <path d="M4,36 L36,6 M27,6 H36 V15"/>
                <path d="M0,25 H44" stroke="#eceff1" strokeDasharray="3 2"/>
            </g>
            <g fontSize={10} fontFamily="monospace" dominantBaseline="middle">
                <text x={50} y={9} fill="#ffc107">{callsign} {Math.round(altitude / 100)}↑</text>
                <text x={50} y={26} fill="#eceff1">{Math.round(Number(cruising_altitude) / 100) || cruising_altitude}</text>
            </g>
        </svg>
    );
}

/** A descent to the next restriction of the STAR. */
function StarDescentPicture({aircraft: {callsign, altitude, star_descent}}: { aircraft: Aircraft }) {
    const crossing = star_descent?.crossings[0];
    if (!crossing) return null;
    const title = `${callsign} is descending on the ${star_descent.star}`;
    return (
        <svg width={170} height={40} role="img" aria-label={title}>
            <title>{title}</title>
            <path d="M2,6 L24,28 H44" stroke={TRAFFIC_COLOR} strokeWidth={1.5} strokeDasharray="4 3" fill="none"/>
            <path d="M34,23 L39,32 H29 Z" fill="#eceff1"/>
            <g fontSize={10} fontFamily="monospace" dominantBaseline="middle" fill="#eceff1">
                <text x={50} y={9}>{callsign} {Math.round(altitude / 100)}↓</text>
                <text x={50} y={26}>{star_descent.star} {crossing.name} <StarRestriction crossing={crossing} svg/></text>
            </g>
        </svg>
    );
}
