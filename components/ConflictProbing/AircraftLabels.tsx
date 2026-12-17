'use client';
import React, {useEffect, useState} from 'react';
import {Marker, useMap} from "react-map-gl/maplibre";
import type {MapRef} from "react-map-gl/maplibre";
import {Box} from "@mui/material";
import {getConflictColor, getConflictPoints, getTimeToConflict} from "@/lib/conflicts";
import {getNearestPoint, placeLabels} from "@/lib/labelPlacement";
import type {Point} from "@/lib/labelPlacement";
import type {ConflictAlert} from "@/types/conflict-probing";

const FONT_SIZE = 11;
const LINE_HEIGHT = 13;
// Digits and capital letters are at most this wide on average, with some space around the text.
const CHARACTER_WIDTH = 7;
const ICON_SIZE = 14;
// The title of the widget, and the attribution at the bottom.
const TITLE = {x: 60, y: 14, width: 120, height: 28};
const ATTRIBUTION_HEIGHT = 14;

const getView = (map: MapRef) => {
    const {lng, lat} = map.getCenter();
    const {clientWidth: width, clientHeight: height} = map.getContainer();

    return {center: [lng, lat], scale: 512 * 2 ** map.getZoom(), width, height};
}

const toMercator = ([longitude, latitude]: number[]): Point => [
    (longitude + 180) / 360,
    0.5 - Math.log(Math.tan(Math.PI / 4 + latitude * Math.PI / 360)) / (2 * Math.PI),
];

/** The callsign and time of every aircraft, where they cover neither each other nor the aircraft. */
export default function AircraftLabels({alerts}: { alerts: ConflictAlert[] }) {

    const {current: map} = useMap();
    const [view, setView] = useState(() => map && getView(map));

    useEffect(() => {
        if (!map) return;
        const update = () => setView(getView(map));
        map.on('moveend', update);
        return () => {
            map.off('moveend', update);
        };
    }, [map]);

    if (!view) return null;

    const {scale, width, height} = view;
    const center = toMercator(view.center);
    const toPixels = (coordinates: number[]): Point => {
        const [x, y] = toMercator(coordinates);
        return [(x - center[0]) * scale + width / 2, (y - center[1]) * scale + height / 2];
    };

    // The most urgent ones get the best places.
    const sorted = alerts.toSorted((a, b) => Number(b.conflict_level === 'RED') - Number(a.conflict_level === 'RED')
        || a.conflict_time_minutes_ahead - b.conflict_time_minutes_ahead || a.callsign.localeCompare(b.callsign));
    const aircraft = sorted.map((alert) => {
        const text = `${alert.callsign} ${getTimeToConflict(alert)}`;
        return {
            text,
            position: toPixels([alert.longitude, alert.latitude]),
            heading: alert.heading,
            width: text.length * CHARACTER_WIDTH,
            height: LINE_HEIGHT,
        };
    });
    const conflictPoints = getConflictPoints(alerts).map(({longitude, latitude}) => toPixels([longitude, latitude]));
    const labels = placeLabels(aircraft, {
        width,
        height,
        tracks: alerts.map(({track}) => track.map(toPixels)),
        boxes: [
            ...[...aircraft.map(({position}) => position), ...conflictPoints]
                .map(([x, y]) => ({x, y, width: ICON_SIZE, height: ICON_SIZE})),
            TITLE,
            {x: width / 2, y: height - ATTRIBUTION_HEIGHT / 2, width, height: ATTRIBUTION_HEIGHT},
        ],
    });

    return sorted.map((alert, i) => {
        const {position, text} = aircraft[i];
        const label = labels[i];
        const [x, y] = [label.x - position[0], label.y - position[1]];
        const [lineX, lineY] = getNearestPoint([0, 0], {...label, x, y});
        const distance = Math.hypot(lineX, lineY);
        const color = getConflictColor(alert);

        return (
            <Marker key={alert.callsign} longitude={alert.longitude} latitude={alert.latitude}
                    style={{pointerEvents: 'none',}}>
                <Box sx={{position: 'relative', width: 0, height: 0,}}>
                    {/* Only a label that is not next to its aircraft needs a line. */}
                    {distance > 12 && <svg style={{position: 'absolute', overflow: 'visible',}} width={1} height={1}>
                        <line x1={lineX * 7 / distance} y1={lineY * 7 / distance} x2={lineX} y2={lineY}
                              stroke={color} strokeWidth={1} opacity={0.6}/>
                    </svg>}
                    <Box component="span" sx={{
                        position: 'absolute',
                        left: x - label.width / 2,
                        top: y - label.height / 2,
                        width: label.width,
                        // Next to the aircraft, or to its line.
                        textAlign: lineX > 4 ? 'left' : lineX < -4 ? 'right' : 'center',
                        whiteSpace: 'nowrap',
                        fontSize: FONT_SIZE,
                        fontWeight: 'bold',
                        lineHeight: `${LINE_HEIGHT}px`,
                        color,
                        textShadow: '0 0 2px black, 0 0 2px black, 0 0 2px black',
                    }}>{text}</Box>
                </Box>
            </Marker>
        );
    });
}
