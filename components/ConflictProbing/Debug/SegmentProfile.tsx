import React, {useEffect, useRef, useState} from 'react';
import {Box} from "@mui/material";
import {getRestrictions, OTHER_COLOR, TRAFFIC_COLOR} from "@/lib/conflicts";
import {getExplainedColor, getSegmentLines} from "@/lib/explanations";
import type {Segment} from "@/lib/explanations";
import type {ConflictExplanation, ExplainedStep, PredictionPoint} from "@/types/conflict-probing";

const HEIGHT = 300;
const LEFT = 48;
const RIGHT = 16;
const TOP = 26;
const BOTTOM = 24;
const CHARACTER_WIDTH = 6.6;
// The smallest range of altitudes.
const MIN_FEET = 8000;

/** The altitude along the route. */
export default function SegmentProfile({explanation, segments, hovered, onHover}: {
    explanation: ConflictExplanation,
    segments: Segment[],
    hovered: number | undefined,
    onHover: (segment: number | undefined) => void,
}) {
    const ref = useRef<HTMLDivElement>(null);
    const [width, setWidth] = useState(1000);

    useEffect(() => {
        const element = ref.current;
        if (!element) return;
        const observer = new ResizeObserver(() => setWidth(element.clientWidth));
        observer.observe(element);
        return () => observer.disconnect();
    }, []);

    const {steps, conflicts, crossings, remaining_fixes, assigned_altitude} = explanation;
    const last = steps[steps.length - 1];
    if (!last || last.nm === 0) return <Box ref={ref}/>;

    const toPoints = (path: PredictionPoint[]) =>
        path.filter(({mins}) => mins <= last.mins).map(({mins, altitude}) => ({nm: getDistance(steps, mins), altitude}));
    const others = conflicts.map((conflict) => ({
        ...conflict,
        color: getExplainedColor(conflict),
        // By time, so this shows how their altitudes meet, not where the other one is.
        points: toPoints(conflict.steps),
        // The path of a what-if.
        ownPoints: toPoints(conflict.own_steps ?? []),
    }));
    const altitudes = [...steps, ...others.flatMap(({points, ownPoints}) => [...points, ...ownPoints])].map(({altitude}) => altitude);
    const [lowest, highest] = [Math.min(...altitudes), Math.max(...altitudes)];
    const space = Math.max(MIN_FEET - (highest - lowest), 0) / 2 + 2000;
    const bottom = Math.max(0, lowest - space);
    // Above the line there is space for the labels.
    const top = highest + space + (highest - bottom) * 0.25;

    const toX = (nm: number) => LEFT + Math.min(nm / last.nm, 1) * (width - LEFT - RIGHT);
    const toY = (altitude: number) => TOP + (top - altitude) / (top - bottom) * (HEIGHT - TOP - BOTTOM);
    const interval = top - bottom > 25000 ? 10000 : 5000;
    const levels = Array.from({length: 20}, (_, i) => i * interval).filter((altitude) => altitude >= bottom && altitude <= top);

    const fixes = getFixesWithLabel(remaining_fixes.filter(({nm}) => nm <= last.nm), toX);
    const minutes = Array.from({length: 11}, (_, i) => i * 2).filter((mins) => mins <= last.mins);

    return (
        <Box ref={ref} sx={{width: '100%', overflow: 'hidden', mt: 1, typography: 'body2'}}>
            <svg width={width} height={HEIGHT} fontSize={12} style={{display: 'block'}} role="img"
                 aria-label={`Predicted altitude of ${explanation.callsign} along its route`} onPointerLeave={() => onHover(undefined)}>
                {levels.map((altitude) => (
                    <g key={altitude}>
                        <line x1={LEFT} x2={width - RIGHT} y1={toY(altitude)} y2={toY(altitude)} stroke={TRAFFIC_COLOR} strokeOpacity={0.2}/>
                        <text x={LEFT - 6} y={toY(altitude) + 4} textAnchor="end" fill={TRAFFIC_COLOR}>{String(altitude / 100).padStart(3, '0')}</text>
                    </g>
                ))}
                {getOutside(steps).map(([start, end]) => (
                    <g key={start}>
                        <rect x={toX(start)} width={toX(end) - toX(start)} y={TOP} height={HEIGHT - TOP - BOTTOM} fill="black" fillOpacity={0.35}/>
                        {toX(end) - toX(start) > 90 &&
                            <text x={(toX(start) + toX(end)) / 2} y={HEIGHT - BOTTOM - 6} textAnchor="middle" fill={TRAFFIC_COLOR}>not probed</text>}
                    </g>
                ))}
                {minutes.map((mins) => (
                    <text key={mins} x={toX(getDistance(steps, mins))} y={12} textAnchor="middle" fill={TRAFFIC_COLOR}>{mins}m</text>
                ))}
                {fixes.map(({name, nm, isShown}) => (
                    <g key={`${name}-${nm}`}>
                        <line x1={toX(nm)} x2={toX(nm)} y1={TOP} y2={HEIGHT - BOTTOM} stroke={TRAFFIC_COLOR} strokeOpacity={0.35} strokeDasharray="2 4"/>
                        {isShown && <text x={toX(nm)} y={HEIGHT - 7} textAnchor="middle" fill={OTHER_COLOR}>{name}</text>}
                    </g>
                ))}
                {assigned_altitude !== null && assigned_altitude > bottom && assigned_altitude < top && <>
                    <line x1={LEFT} x2={width - RIGHT} y1={toY(assigned_altitude)} y2={toY(assigned_altitude)}
                          stroke={OTHER_COLOR} strokeOpacity={0.5} strokeDasharray="6 4"/>
                    <text x={width - RIGHT} y={toY(assigned_altitude) + 14} textAnchor="end" fill={TRAFFIC_COLOR}>assigned</text>
                </>}
                {others.map(({callsign, points, color}) => points.length > 1 && (
                    <g key={callsign}>
                        <polyline points={points.map(({nm, altitude}) => `${toX(nm)},${toY(altitude)}`).join(' ')}
                                  fill="none" stroke={color} strokeWidth={1.5} strokeDasharray="5 4"/>
                        <text x={LEFT + 4} y={toY(points[0].altitude) + (points[0].altitude > steps[0].altitude ? -14 : 24)} fill={color}>{callsign}</text>
                    </g>
                ))}
                {others.map(({callsign, ownPoints, color}) => {
                    const end = ownPoints[ownPoints.length - 1];
                    return ownPoints.length > 1 && (
                        <g key={callsign}>
                            <polyline points={ownPoints.map(({nm, altitude}) => `${toX(nm)},${toY(altitude)}`).join(' ')}
                                      fill="none" stroke={color} strokeWidth={3} strokeDasharray="5 4"/>
                            <text x={toX(end.nm) + 6} y={toY(end.altitude) + 4} fill={color}>
                                {end.altitude < steps[0].altitude ? 'if it descends' : 'if it climbs'}
                            </text>
                        </g>
                    );
                })}
                {segments.map((segment, i) => {
                    const points = [
                        {nm: segment.start_nm, altitude: segment.start_altitude},
                        ...steps.filter(({nm}) => nm > segment.start_nm && nm < segment.end_nm),
                        {nm: segment.end_nm, altitude: segment.end_altitude},
                    ];
                    const [x1, x2] = [toX(segment.start_nm), toX(segment.end_nm)];
                    const lines = getSegmentLines(segment).filter((line) => line.length * CHARACTER_WIDTH < x2 - x1);
                    const highestY = Math.min(...points.map(({altitude}) => toY(altitude)));
                    return (
                        <g key={segment.start_mins} onPointerEnter={() => onHover(i)}>
                            <rect x={x1} width={x2 - x1} y={TOP} height={HEIGHT - TOP - BOTTOM} fill={segment.color} fillOpacity={i === hovered ? 0.18 : 0.06}/>
                            <polyline points={points.map(({nm, altitude}) => `${toX(nm)},${toY(altitude)}`).join(' ')}
                                      fill="none" stroke={segment.color} strokeWidth={i === hovered ? 6 : 4}/>
                            {lines.map((line, j) => (
                                <text key={line} x={(x1 + x2) / 2} y={Math.max(TOP + 14, highestY - 14 * lines.length) + j * 14} textAnchor="middle"
                                      fill={OTHER_COLOR} fontWeight={j === 0 ? 'bold' : undefined}>{line}</text>
                            ))}
                        </g>
                    );
                })}
                {segments.slice(1).map(({start_nm, start_altitude}) => (
                    <circle key={start_nm} cx={toX(start_nm)} cy={toY(start_altitude)} r={5} fill="#111" stroke={OTHER_COLOR} strokeWidth={2}/>
                ))}
                {crossings.filter(({nm}) => nm <= last.nm).map((crossing) => (
                    <g key={crossing.name} stroke={OTHER_COLOR} strokeWidth={2}>
                        {crossing.min_altitude !== null && <path d={`M${toX(crossing.nm) - 9} ${toY(crossing.min_altitude)}h18`}/>}
                        {crossing.max_altitude !== null && <path d={`M${toX(crossing.nm) - 9} ${toY(crossing.max_altitude)}h18`}/>}
                        <text x={toX(crossing.nm)} y={toY(crossing.min_altitude ?? crossing.max_altitude ?? 0) + 17} textAnchor="middle"
                              stroke="none" fill={OTHER_COLOR}>
                            {getRestrictions(crossing).map(({level, line}, j) =>
                                <tspan key={level} dx={j ? 5 : 0} textDecoration={line}>{level}</tspan>)}
                        </text>
                    </g>
                ))}
                {others.map(({callsign, mins, own_steps, color}) => (
                    <circle key={callsign} cx={toX(getDistance(steps, mins))} cy={toY(getAltitude(own_steps ?? steps, mins))} r={8} fill="none"
                            stroke={color} strokeWidth={2}/>
                ))}
            </svg>
        </Box>
    );
}

/** Hides the names that would overlap. */
const getFixesWithLabel = <T extends { name: string, nm: number }>(fixes: T[], toX: (nm: number) => number) => {
    let end = -Infinity;
    return fixes.map((fix) => {
        const [x, half] = [toX(fix.nm), fix.name.length * CHARACTER_WIDTH / 2];
        const isShown = x - half > end + 6;
        if (isShown) end = x + half;
        return {...fix, isShown};
    });
}

const interpolate = <K extends 'nm' | 'altitude'>(steps: ({ mins: number } & Record<K, number>)[], mins: number, key: K): number => {
    const next = steps.findIndex((step) => step.mins >= mins);
    if (next <= 0) return steps[next === 0 ? 0 : steps.length - 1][key];
    const [a, b] = [steps[next - 1], steps[next]];
    return a[key] + (b[key] - a[key]) * (mins - a.mins) / (b.mins - a.mins);
}
const getDistance = (steps: ExplainedStep[], mins: number) => interpolate(steps, mins, 'nm');
const getAltitude = (steps: PredictionPoint[], mins: number) => interpolate(steps, mins, 'altitude');

/** The parts outside of the boundary, as [from, to] in NM. */
const getOutside = (steps: ExplainedStep[]) => {
    const parts: [number, number][] = [];
    steps.slice(1).forEach((step, i) => {
        if (step.nearly_inside || steps[i].nearly_inside) return;
        const part = parts[parts.length - 1];
        if (part?.[1] === steps[i].nm) part[1] = step.nm; else parts.push([steps[i].nm, step.nm]);
    });
    return parts;
}
