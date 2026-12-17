'use client';
import React from 'react';
import {Box, Stack, Typography} from "@mui/material";
import {useVnasFeed} from "@/components/Providers/RealtimeProvider";
import {useTrainingMode} from "@/components/Providers/TrainingModeProvider";
import {useRadarPositionMessages} from "@/hooks/useRadarPositionMessages";
import {
    findPositions,
    formatFrequency,
    getAreaCoverage,
    getPositionKey,
    getSectorNumber,
    getVnasFacilityId,
    groupByArea,
    isRadarPosition,
    type RadarArea
} from "@/lib/vnas";
import type {VnasPosition} from "@/types";

// Nearly every TRACON position is called "... Radar", which leaves no room for the rest of the name.
const shorten = (name: string) => name.replace(/ Radar$/, '');

/**
 * The open radar positions, grouped by area. The first area is the main one, which is shown even if it is empty. If it
 * is a whole facility with areas (PCT), each of those is shown.
 */
export default function RadarPositions({areas}: { areas: RadarArea[] }) {

    const feed = useVnasFeed();
    const trainingMode = useTrainingMode();
    const facilityIds = areas.map(({id}) => getVnasFacilityId(id));
    const allPositions = findPositions(feed, (position) =>
        isRadarPosition(position) && facilityIds.includes(position.facilityId));

    useRadarPositionMessages(feed && allPositions);

    if (trainingMode) return <Typography color="gray">DISABLED FOR TRAINING</Typography>;
    if (!feed) return <Typography color="red">NO VNAS DATA</Typography>;

    const groups = groupByArea(allPositions, areas);
    const mainId = areas[0]?.id;
    const subareaIds = areas.map(({id}) => id).filter((id) => id.startsWith(`${mainId}-`));
    const mainIds = subareaIds.length > 0 ? subareaIds : [mainId];

    return groups
        .filter(({id, positions}) => mainIds.includes(id) || positions.length > 0)
        .map(({id, positions}) => (
            <Box key={id}>
                <Stack direction="row" justifyContent="space-between"
                       sx={{position: 'sticky', top: 0, px: 0.5, backgroundColor: '#2e2e2e',}}>
                    <Typography variant="body2" fontWeight="bold"
                                color={mainIds.includes(id) ? 'cyan' : 'white'}>{id}</Typography>
                    <Typography variant="body2" color="text.secondary">{positions.length || ''}</Typography>
                </Stack>
                {positions.length === 0 && <EmptyArea area={areas.find((area) => area.id === id)}
                                                      positions={allPositions}/>}
                <Box sx={{columns: '150px 2', columnGap: 1.5, px: 0.5, py: 0.25,}}>
                    {positions.map((position) => <PositionRow key={getPositionKey(position)} position={position}/>)}
                </Box>
            </Box>
        ));
}

/** Another area of the facility can have the sectors of an area that nobody is logged in to. */
function EmptyArea({area, positions}: { area?: RadarArea, positions: VnasPosition[] }) {

    const coverage = area && getAreaCoverage(area, positions);

    if (!coverage) return <Typography variant="body2" color="text.secondary" sx={{px: 0.5,}}>NONE ONLINE IN THIS
        AREA</Typography>;

    const {coveredBy, closed} = coverage;

    return (
        <Box sx={{px: 0.5,}}>
            {coveredBy.map((position) => (
                <Typography key={getPositionKey(position)} variant="body2" title={position.callsign}>
                    Covered by <Box component="span" color="gold" fontWeight="bold">{shorten(position.name)}</Box>
                    {' '}<Box component="span" color="lightgreen">{formatFrequency(position)}</Box>
                </Typography>
            ))}
            {coveredBy.length === 0 && <Typography variant="body2" color="red">CLOSED</Typography>}
            {coveredBy.length > 0 && closed.length > 0 &&
                <Typography variant="body2" color="red">CLOSED: {closed.join(', ')}</Typography>}
        </Box>
    );
}

function PositionRow({position}: { position: VnasPosition }) {

    const {name, callsign, coveredBy} = position;
    const number = getSectorNumber(position);

    return (
        <Box title={`${name} (${callsign})`} sx={{breakInside: 'avoid',}}>
            <Stack direction="row" spacing={0.75} sx={{fontVariantNumeric: 'tabular-nums',}}>
                {number && <Typography variant="body2" color="gold" fontWeight="bold">{number}</Typography>}
                <Typography variant="body2" color={number ? 'white' : 'gold'} fontWeight={number ? undefined : 'bold'}
                            noWrap sx={{flex: 1,}}>{number ? name.slice(0, -number.length - 1) : shorten(name)}</Typography>
                <Typography variant="body2" color="lightgreen">{formatFrequency(position)}</Typography>
            </Stack>
            {coveredBy && <Typography variant="caption" color="text.secondary" display="block" lineHeight={1.2}
                                      noWrap>by {shorten(coveredBy)}</Typography>}
        </Box>
    );
}
