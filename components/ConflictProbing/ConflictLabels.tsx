'use client';
import React from 'react';
import {Marker} from "react-map-gl/maplibre";
import {Box} from "@mui/material";
import {getAircraftInConflict, TRAFFIC_COLOR} from "@/lib/conflicts";
import {getNearestPoint, placeLabels, placeSimply} from "@/lib/labelPlacement";
import {useMapProjection} from "@/hooks/useMapProjection";
import {getAircraftColor} from "@/components/ConflictProbing/ConflictPicture";
import type {ConflictPair} from "@/lib/conflicts";
import type {Aircraft} from "@/types/conflict-probing";

const FONT_SIZE = 11;
const LINE_HEIGHT = 13;
// Average, with some space around the text.
const CHARACTER_WIDTH = 7.2;
// The lines below a callsign are not bold.
const DETAIL_CHARACTER_WIDTH = 6.4;
const DETAIL_COLOR = '#b0bec5';
const ICON_SIZE = 14;
const ATTRIBUTION_HEIGHT = 14;
// With more, finding the best places for all would block the page.
const MAX_BEST_PLACES = 50;

/** Callsigns and details, placed so that they cover neither each other nor the conflicts. */
export default function ConflictLabels({pairs, others = [], details, sideWidth}: {
    pairs: ConflictPair[],
    /** Aircraft without a conflict. */
    others?: Aircraft[],
    /** The lines below each callsign, by callsign. */
    details?: Map<string, string[]>,
    /** The part at the right of the map that is covered. */
    sideWidth: number,
}) {

    const projection = useMapProjection();
    if (!projection) return null;

    const {width, height, toPixels} = projection;

    // The most urgent ones get the best places.
    const inConflict = getAircraftInConflict(pairs);
    const labels = [
        ...inConflict.map(({aircraft, pair}) => ({aircraft, color: getAircraftColor(pair, aircraft)})),
        ...others.map((aircraft) => ({aircraft, color: TRAFFIC_COLOR})),
    ]
        .map(({aircraft: ac, color}) => {
            const lines = details?.get(ac.callsign) ?? [];
            return {
                text: ac.callsign,
                key: ac.callsign,
                lines,
                coordinates: [ac.longitude, ac.latitude],
                position: toPixels([ac.longitude, ac.latitude]),
                heading: ac.heading,
                color,
                width: Math.max(ac.callsign.length * CHARACTER_WIDTH, ...lines.map((line) => line.length * DETAIL_CHARACTER_WIDTH)),
                height: LINE_HEIGHT * (1 + lines.length),
            };
        });
    const iconBoxes = [
        ...labels.map(({coordinates}) => coordinates),
        ...pairs.flatMap(({point}) => point ? [point] : []),
    ].map(toPixels).map(([x, y]) => ({x, y, width: ICON_SIZE, height: ICON_SIZE}));
    const bestPlaces = labels.length <= MAX_BEST_PLACES ? labels.length : inConflict.length;
    const bestBoxes = placeLabels(labels.slice(0, bestPlaces), {
        width,
        height,
        tracks: pairs.flatMap(({aircraft}) => aircraft.map(({track}) => track.map(toPixels))),
        boxes: [
            ...iconBoxes,
            {x: width - sideWidth / 2, y: height / 2, width: sideWidth, height},
            {x: width / 2, y: height - ATTRIBUTION_HEIGHT / 2, width, height: ATTRIBUTION_HEIGHT},
        ],
    });
    const boxes = [...bestBoxes, ...placeSimply(labels.slice(bestPlaces), [...iconBoxes, ...bestBoxes])];

    return labels.map(({key, coordinates, position, text, lines, color}, i) => {
        const box = boxes[i];
        const [x, y] = [box.x - position[0], box.y - position[1]];
        const [lineX, lineY] = getNearestPoint([0, 0], {...box, x, y});
        const distance = Math.hypot(lineX, lineY);

        return (
            <Marker key={key} longitude={coordinates[0]} latitude={coordinates[1]} style={{pointerEvents: 'none',}}>
                <Box sx={{position: 'relative', width: 0, height: 0,}}>
                    {distance > 12 && <svg style={{position: 'absolute', overflow: 'visible',}} width={1} height={1}>
                        <line x1={lineX * 7 / distance} y1={lineY * 7 / distance} x2={lineX} y2={lineY}
                              stroke={color} strokeWidth={1} opacity={0.6}/>
                    </svg>}
                    <Box sx={{
                        position: 'absolute',
                        left: x - box.width / 2,
                        top: y - box.height / 2,
                        width: box.width,
                        height: box.height,
                        // Next to the aircraft, or to its line.
                        textAlign: lineX > 4 ? 'left' : lineX < -4 ? 'right' : 'center',
                        whiteSpace: 'nowrap',
                        fontSize: FONT_SIZE,
                        fontWeight: 'bold',
                        lineHeight: `${LINE_HEIGHT}px`,
                        color,
                        textShadow: '0 0 2px black, 0 0 2px black, 0 0 2px black',
                    }}>
                        {text}
                        {lines.map((line) => <Box key={line} sx={{color: DETAIL_COLOR, fontWeight: 'normal',}}>{line}</Box>)}
                    </Box>
                </Box>
            </Marker>
        );
    });
}
