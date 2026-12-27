'use client';
import React, {useMemo, useState} from 'react';
import {Autocomplete, Box, Button, Grid, Link, Stack, TextField, ToggleButton, ToggleButtonGroup, Typography} from "@mui/material";
import {useRouter, useSearchParams} from "next/navigation";
import {fetchConflictExplanation, fetchConflictProbingData, fetchExplainedCallsigns} from "@/actions/conflictProbing";
import {useServerQuery} from "@/hooks/useServerQuery";
import {useConflictProbingBoundary} from "@/hooks/useConflictProbingBoundary";
import SegmentMap from "@/components/ConflictProbing/Debug/SegmentMap";
import SegmentProfile from "@/components/ConflictProbing/Debug/SegmentProfile";
import {getConflictColor, getConflictGroups, getConflictPairs, getTimeToConflict, OTHER_COLOR, toConflictAlerts} from "@/lib/conflicts";
import {getConflictText, getExplainedColor, getFacts, getNearestText, getSegments, getSegmentText} from "@/lib/explanations";
import type {ConflictExplanation} from "@/types/conflict-probing";

/** Why an aircraft is predicted where it is, and why it has an alert or not. */
export default function DebugWindow() {
    const callsign = useSearchParams().get('callsign')?.trim() || null;
    const router = useRouter();
    const {boundary, settled} = useConflictProbingBoundary();
    const {data: callsigns} = useServerQuery('conflict-debug-callsigns', fetchExplainedCallsigns, {interval: 15 * 1000});
    const {data: traffic} = useServerQuery('conflict-debug-traffic', fetchConflictProbingData, {interval: 15 * 1000});
    const {data: explanation, failed} = useServerQuery(`conflict-debug-${callsign}`,
        () => fetchConflictExplanation(callsign ?? ''), {interval: 5000, enabled: callsign !== null});
    const [hovered, setHovered] = useState<number>();

    const [only, setOnly] = useState<{ callsign: string, other: string }>();
    const other = only?.callsign === callsign && explanation?.conflicts.some((conflict) => conflict.callsign === only?.other)
        ? only?.other : undefined;
    const shown = explanation && other ? {...explanation, conflicts: explanation.conflicts.filter((conflict) => conflict.callsign === other)}
        : explanation ?? undefined;
    const groups = useMemo(() => getConflictGroups(getConflictPairs(toConflictAlerts(traffic?.alerts ?? []))), [traffic]);

    const segments = useMemo(() => explanation ? getSegments(explanation) : [], [explanation]);
    const handleSelect = (value: string | null) =>
        router.replace(value ? `?${new URLSearchParams({callsign: value})}` : '?', {scroll: false});

    const others = [...(traffic?.alerts ?? []), ...(traffic?.non_alerts ?? [])].filter((aircraft) => aircraft.callsign !== callsign);
    const segment = hovered === undefined ? undefined : segments[hovered];

    return (
        <Box sx={{p: 2}}>
            <Stack direction="row" spacing={1} useFlexGap sx={{flexWrap: 'wrap', alignItems: 'center', mb: 1.5}}>
                <Autocomplete size="small" options={callsigns ?? []} value={callsign} onChange={(_, value) => handleSelect(value)}
                              // It can leave the list while it is selected.
                              isOptionEqualToValue={(option, value) => option === value}
                              renderInput={(params) => <TextField {...params} label="Aircraft"/>} sx={{width: 200}}/>
                {(traffic?.alerts ?? []).length > 0 && <Typography variant="body2" color="textSecondary">Alerts:</Typography>}
                {groups.map(({key, hub, pairs}) => {
                    const color = getConflictColor(pairs[0]);
                    const all = [...new Set([...(hub ? [hub.callsign] : []), ...pairs.flatMap(({callsigns}) => callsigns)])];
                    return (
                        <Box key={key} sx={{border: '1px solid #444', borderRadius: 1}}>
                            {all.map((name) => (
                                <Button key={name} size="small" onClick={() => handleSelect(name)}
                                        variant={name === callsign ? 'outlined' : 'text'}
                                        sx={{color: name === hub?.callsign ? OTHER_COLOR : color, borderColor: color, minWidth: 0}}>
                                    {name}
                                </Button>
                            ))}
                        </Box>
                    );
                })}
            </Stack>
            {explanation && explanation.conflicts.length > 1 && <ToggleButtonGroup
                exclusive size="small" value={other ?? ''} sx={{mb: 1.5}}
                onChange={(_, value: string | null) => setOnly(value && callsign ? {callsign, other: value} : undefined)}>
                <ToggleButton value="" sx={{py: 0.25}}>All conflicts</ToggleButton>
                {explanation.conflicts.map((conflict) => (
                    <ToggleButton key={conflict.callsign} value={conflict.callsign} sx={{py: 0.25}}
                                  style={{color: getExplainedColor(conflict)}}>
                        {conflict.callsign} {getTimeToConflict({conflict_time_minutes_ahead: conflict.mins})}
                    </ToggleButton>
                ))}
            </ToggleButtonGroup>}
            {settled && <SegmentMap boundary={boundary} explanation={shown} segments={segments} others={others}
                                    hovered={hovered} onHover={setHovered} onSelect={handleSelect}/>}
            {!callsign && <Typography sx={{mt: 2}}>Select an aircraft.</Typography>}
            {callsign && failed && <Typography color="error" sx={{mt: 2}}>Could not load this aircraft.</Typography>}
            {callsign && !failed && explanation === null && <Typography sx={{mt: 2}}>
                {callsign} is not predicted: VFR, no flight plan, too low or too far away.
            </Typography>}
            {explanation && shown && <>
                <SegmentProfile explanation={shown} segments={segments} hovered={hovered} onHover={setHovered}/>
                <Typography variant="body2" sx={{minHeight: '3em', color: segment ? segment.color : 'text.secondary'}}>
                    {segment ? getSegmentText(segment) : 'Point at a segment for details.'}
                </Typography>
                <Details explanation={explanation} onSelect={handleSelect}/>
            </>}
        </Box>
    );
}

function Details({explanation, onSelect}: { explanation: ConflictExplanation, onSelect: (callsign: string) => void }) {
    const {conflicts, nearest} = explanation;

    return (
        <Grid container columns={2} spacing={3}>
            <Grid size={{xs: 2, md: 1}}>
                <Title>Conflicts</Title>
                {conflicts.length === 0 && <Typography variant="body2">None.</Typography>}
                {conflicts.map((conflict) => (
                    <Entry key={conflict.callsign} title={conflict.callsign} onClick={() => onSelect(conflict.callsign)}
                           color={getExplainedColor(conflict)}>
                        {getConflictText(conflict)}
                    </Entry>
                ))}
                {nearest.length > 0 && <Title>Nearest others</Title>}
                {nearest.map((other) => (
                    <Entry key={other.callsign} title={other.callsign} onClick={() => onSelect(other.callsign)}>{getNearestText(other)}</Entry>
                ))}
            </Grid>
            <Grid size={{xs: 2, md: 1}}>
                <Title>Aircraft</Title>
                {getFacts(explanation).map(([topic, text]) => <Entry key={topic} title={topic}>{text}</Entry>)}
            </Grid>
        </Grid>
    );
}

const Title = ({children}: { children: React.ReactNode }) =>
    <Typography variant="subtitle2" sx={{mt: 1.5, mb: 0.5}}>{children}</Typography>;

const Entry = ({title, color, onClick, children}: { title: string, color?: string, onClick?: () => void, children: React.ReactNode }) => (
    <Box sx={{display: 'flex', gap: 1.5, mb: 0.5}}>
        <Box sx={{width: 96, flexShrink: 0}}>
            {onClick
                ? <Link component="button" variant="body2" onClick={onClick} sx={{fontWeight: 'bold', color: color ?? 'text.primary'}}>{title}</Link>
                : <Typography variant="body2" sx={{fontWeight: 'bold'}}>{title}</Typography>}
        </Box>
        <Typography variant="body2" sx={{minWidth: 0, overflowWrap: 'anywhere'}}>{children}</Typography>
    </Box>
);
