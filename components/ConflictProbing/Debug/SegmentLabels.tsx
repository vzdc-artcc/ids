import React from 'react';
import {Marker} from "react-map-gl/maplibre";
import {Box} from "@mui/material";
import {useMapProjection} from "@/hooks/useMapProjection";
import {OTHER_COLOR, TRAFFIC_COLOR} from "@/lib/conflicts";
import {getExplainedColor, getPosition, getSegmentLines, toLevel} from "@/lib/explanations";
import type {Segment} from "@/lib/explanations";
import {getNearestPoint, placeLabels} from "@/lib/labelPlacement";
import type {Point} from "@/lib/labelPlacement";
import type {ConflictExplanation} from "@/types/conflict-probing";

const FONT_SIZE = 12;
const LINE_HEIGHT = 15;
const CHARACTER_WIDTH = 6.7;
const PADDING = 5;

/** What happens in each segment, the fixes and the conflicts. */
export default function SegmentLabels({explanation, segments}: { explanation: ConflictExplanation, segments: Segment[] }) {
    const projection = useMapProjection();
    if (!projection) return null;

    const {width, height, toPixels} = projection;
    const {steps, conflicts, remaining_fixes} = explanation;
    const end = steps[steps.length - 1]?.nm ?? 0;
    const fixes = remaining_fixes.filter(({nm}) => nm <= end);

    // Where the others are at the time of their conflict.
    const meetings = conflicts.flatMap((conflict) => getPosition(conflict.steps, conflict.mins) ?? []);
    const paths = segments.map(({path}) => path.map(toPixels));
    const labels = [
        ...segments.map((segment, i) => ({
            key: `segment-${segment.start_mins}`,
            lines: getSegmentLines(segment),
            position: getMiddle(paths[i]),
            color: segment.color,
            box: true,
        })),
        ...conflicts.map((conflict) => {
            const {longitude, latitude} = getPosition(conflict.own_steps ?? steps, conflict.mins) ?? explanation;
            return {
                key: `conflict-${conflict.callsign}`,
                lines: [
                    `Conflict with ${conflict.callsign}`,
                    `${conflict.mins < 0.5 ? 'now' : `in ${Math.round(conflict.mins)} min`}: ${conflict.nm} NM, ${conflict.altitude_diff} ft`,
                ],
                position: toPixels([longitude, latitude]),
                color: getExplainedColor(conflict),
                box: true,
            };
        }),
        // The other aircraft, where it is now.
        ...conflicts.filter((conflict) => conflict.steps.length > 0).map((conflict) => {
            const [{longitude, latitude, altitude}] = conflict.steps;
            // Far enough ahead to see that it climbs or descends.
            const then = getPosition(conflict.steps, Math.max(conflict.mins, 2))?.altitude ?? altitude;
            const isLevel = Math.abs(then - altitude) < 300;
            return {
                key: `other-${conflict.callsign}`,
                lines: [conflict.callsign, isLevel ? `\u2192 ${toLevel(altitude)}` : `${then > altitude ? '\u2197' : '\u2198'} ${toLevel(altitude)} to ${toLevel(then)}`],
                position: toPixels([longitude, latitude]),
                color: getExplainedColor(conflict),
                box: true,
            };
        }),
        {
            key: 'own', lines: [explanation.callsign], position: toPixels([explanation.longitude, explanation.latitude]), color: OTHER_COLOR, box: true,
        },
        ...fixes.map(({name, longitude, latitude, nm}) => ({
            key: `fix-${name}-${nm}`, lines: [name], position: toPixels([longitude, latitude]), color: TRAFFIC_COLOR, box: false,
        })),
    ].map((label) => ({
        ...label,
        heading: 0,
        width: Math.max(...label.lines.map((line) => line.length)) * CHARACTER_WIDTH + 2 * PADDING,
        height: label.lines.length * LINE_HEIGHT + (label.box ? 2 * PADDING : 0),
    }));
    const boxes = placeLabels(labels, {
        width, height, tracks: [...paths, ...conflicts.map((conflict) => conflict.steps.map(({longitude, latitude}) => toPixels([longitude, latitude])))],
        boxes: [...labels.map(({position}) => position), ...meetings.map(({longitude, latitude}) => toPixels([longitude, latitude]))]
            .map(([x, y]) => ({x, y, width: 24, height: 24})),
    });

    return (
        <Overlay>
            <svg style={{position: 'absolute', overflow: 'visible'}} width={width} height={height}>
                {labels.map(({key, position, color, box: isBox}, i) => {
                    const [x, y] = getNearestPoint(position, boxes[i]);
                    return isBox && <line key={key} x1={position[0]} y1={position[1]} x2={x} y2={y} stroke={color} strokeWidth={1}/>;
                })}
                {fixes.map(({name, nm, longitude, latitude}) => {
                    const [x, y] = toPixels([longitude, latitude]);
                    return <circle key={`${name}-${nm}`} cx={x} cy={y} r={2.5} fill={OTHER_COLOR}/>;
                })}
                {/* Where one segment ends and the next one starts. */}
                {paths.slice(1).map(([[x, y]], i) => <circle key={i} cx={x} cy={y} r={5} fill="#111" stroke={OTHER_COLOR} strokeWidth={2}/>)}
                {labels.filter(({key}) => key.startsWith('conflict-')).map(({key, position: [x, y], color}) =>
                    <circle key={key} cx={x} cy={y} r={9} fill="none" stroke={color} strokeWidth={3}/>)}
                {conflicts.map((conflict) => {
                    const then = getPosition(conflict.steps, conflict.mins);
                    if (!then) return null;
                    const [x, y] = toPixels([then.longitude, then.latitude]);
                    return <circle key={conflict.callsign} cx={x} cy={y} r={6} stroke="#111" strokeWidth={1.5}
                                   fill={getExplainedColor(conflict)}/>;
                })}
            </svg>
            {labels.map(({key, lines, color, box: isBox}, i) => (
                <Box key={key} sx={{
                    position: 'absolute',
                    left: boxes[i].x - boxes[i].width / 2,
                    top: boxes[i].y - boxes[i].height / 2,
                    width: boxes[i].width,
                    height: boxes[i].height,
                    boxSizing: 'border-box',
                    whiteSpace: 'nowrap',
                    fontSize: isBox ? FONT_SIZE : 11,
                    lineHeight: `${LINE_HEIGHT}px`,
                    ...(isBox ? {px: `${PADDING}px`, py: `${PADDING - 1}px`, bgcolor: '#111d', border: `1px solid ${color}`, borderRadius: 1, color: OTHER_COLOR}
                        : {color, textAlign: 'center', textShadow: '0 0 2px black, 0 0 2px black'}),
                }}>
                    {lines.map((line, j) => <Box key={j} sx={{fontWeight: isBox && j === 0 ? 'bold' : undefined, color: j === 0 && /^(other|conflict)-/.test(key) ? color : undefined}}>{line}</Box>)}
                </Box>
            ))}
        </Overlay>
    );
}

/** On top of the map, and moving with it. */
function Overlay({children}: { children: React.ReactNode }) {
    const projection = useMapProjection();
    if (!projection) return null;
    const [longitude, latitude] = projection.toCoordinates([0, 0]);

    return (
        <Marker longitude={longitude} latitude={latitude} anchor="top-left" style={{pointerEvents: 'none'}}>
            <Box sx={{position: 'relative', width: 0, height: 0}}>{children}</Box>
        </Marker>
    );
}

/** The point halfway along a line. */
const getMiddle = (path: Point[]): Point => {
    const lengths = path.slice(1).map(([x, y], i) => Math.hypot(x - path[i][0], y - path[i][1]));
    let rest = lengths.reduce((sum, length) => sum + length, 0) / 2;
    for (let i = 0; i < lengths.length; i++) {
        if (rest <= lengths[i] && lengths[i] > 0) {
            const part = rest / lengths[i];
            return [path[i][0] + (path[i + 1][0] - path[i][0]) * part, path[i][1] + (path[i + 1][1] - path[i][1]) * part];
        }
        rest -= lengths[i];
    }
    return path[0];
}
