import React, {useEffect} from 'react';
import type {FeatureCollection, LineString} from "geojson";
import Map, {Layer, Marker, Source, useMap} from "react-map-gl/maplibre";
import {AirplanemodeActive} from "@mui/icons-material";
import {Box} from "@mui/material";
import 'maplibre-gl/dist/maplibre-gl.css';
import BoundaryLayers from "@/components/ConflictProbing/BoundaryLayers";
import SegmentLabels from "@/components/ConflictProbing/Debug/SegmentLabels";
import {useMountedWhileVisible} from "@/hooks/useMountedWhileVisible";
import {getInitialView} from "@/lib/boundary";
import {getExplainedColor, getPosition} from "@/lib/explanations";
import {OTHER_COLOR, TRAFFIC_COLOR} from "@/lib/conflicts";
import type {Segment} from "@/lib/explanations";
import type {Aircraft, ConflictExplanation, ConflictProbingBoundary} from "@/types/conflict-probing";

/** The predicted path of one aircraft and what happens on it. */
export default function SegmentMap({boundary, explanation, segments, others, hovered, onHover, onSelect}: {
    boundary: ConflictProbingBoundary | undefined,
    explanation: ConflictExplanation | undefined,
    segments: Segment[],
    others: Aircraft[],
    hovered: number | undefined,
    onHover: (segment: number | undefined) => void,
    onSelect: (callsign: string) => void,
}) {
    const showMap = useMountedWhileVisible();

    const lines: FeatureCollection<LineString> = {
        type: 'FeatureCollection',
        features: segments.map(({color, path}, i) => ({
            type: 'Feature',
            properties: {color, index: i, width: i === hovered ? 7 : 4},
            geometry: {type: 'LineString', coordinates: path},
        })),
    };
    const conflicts = explanation?.conflicts ?? [];
    const tracks: FeatureCollection<LineString> = {
        type: 'FeatureCollection',
        features: conflicts.filter(({steps}) => steps.length > 1).map(({steps, level, confidence}) => ({
            type: 'Feature',
            properties: {color: getExplainedColor({level, confidence})},
            geometry: {type: 'LineString', coordinates: steps.map(({longitude, latitude}) => [longitude, latitude])},
        })),
    };

    // Between where both are at the time of the conflict.
    const meetings: FeatureCollection<LineString> = {
        type: 'FeatureCollection',
        features: conflicts.flatMap(({steps, own_steps, mins, level, confidence}) => {
            const points = [getPosition(own_steps ?? explanation?.steps ?? [], mins), getPosition(steps, mins)];
            return points[0] && points[1] ? [{
                type: 'Feature',
                properties: {color: getExplainedColor({level, confidence})},
                geometry: {type: 'LineString', coordinates: points.map((point) => [point!.longitude, point!.latitude])},
            }] : [];
        }),
    };
    const getConflictWith = (callsign: string) => conflicts.find((conflict) => conflict.callsign === callsign);

    return (
        <Box sx={{height: '58vh', minHeight: 360}}>
            {showMap && <Map mapStyle="https://basemaps.cartocdn.com/gl/dark-matter-nolabels-gl-style/style.json"
                             initialViewState={getInitialView(boundary, 24)} style={{width: '100%', height: '100%'}}
                             // The labels are placed for a map with north up.
                             dragRotate={false}
                             touchPitch={false}
                             onLoad={({target}) => {
                                 target.touchZoomRotate.disableRotation();
                                 target.keyboard.disableRotation();
                             }}
                             interactiveLayerIds={['segments']}
                             onMouseMove={({features}) => onHover(features?.[0]?.properties.index)}
                             onMouseLeave={() => onHover(undefined)}>
                {boundary && <BoundaryLayers boundary={boundary}/>}
                <Source id="segments" type="geojson" data={lines}>
                    <Layer id="segments" type="line" layout={{'line-join': 'round'}}
                           paint={{'line-color': ['get', 'color'], 'line-width': ['get', 'width']}}/>
                </Source>
                {/* Next to the segments, as both aircraft are often on the same route. */}
                <Source id="conflict-tracks" type="geojson" data={tracks}>
                    <Layer id="conflict-tracks" type="line"
                           paint={{'line-color': ['get', 'color'], 'line-width': 2.5, 'line-dasharray': [3, 2], 'line-offset': 6}}/>
                </Source>
                <Source id="meetings" type="geojson" data={meetings}>
                    <Layer id="meetings" type="line" paint={{'line-color': ['get', 'color'], 'line-width': 3}}/>
                </Source>
                {others.map(({callsign, longitude, latitude, heading}) => {
                    const conflict = getConflictWith(callsign);
                    return (
                        <Marker key={callsign} longitude={longitude} latitude={latitude} style={{zIndex: conflict ? 1 : 0}}>
                            <AirplanemodeActive titleAccess={callsign} onClick={() => onSelect(callsign)} sx={{
                                color: conflict ? getExplainedColor(conflict) : TRAFFIC_COLOR,
                                fontSize: conflict ? 26 : 14,
                                opacity: conflict || conflicts.length === 0 ? 1 : 0.5,
                                cursor: 'pointer',
                                transform: `rotate(${heading}deg)`,
                            }}/>
                        </Marker>
                    );
                })}
                {explanation && <>
                    <Marker longitude={explanation.longitude} latitude={explanation.latitude}>
                        <AirplanemodeActive sx={{color: OTHER_COLOR, fontSize: 26, transform: `rotate(${explanation.track ?? explanation.heading}deg)`}}/>
                    </Marker>
                    <SegmentLabels explanation={explanation} segments={segments}/>
                    {/* After the labels, so that they already listen for the move. */}
                    <FitPath key={explanation.callsign} explanation={explanation}/>
                </>}
            </Map>}
        </Box>
    );
}

/** Moves the map to the prediction and its conflicts when another aircraft is selected. */
function FitPath({explanation: {steps: own, conflicts}}: { explanation: ConflictExplanation }) {
    const {current: map} = useMap();

    useEffect(() => {
        if (!map || own.length === 0) return;
        const steps = [...own, ...conflicts.flatMap((conflict) => conflict.steps.filter(({mins}) => mins <= conflict.mins))];
        const longitudes = steps.map(({longitude}) => longitude);
        const latitudes = steps.map(({latitude}) => latitude);
        // The labels are around the path.
        map.fitBounds([Math.min(...longitudes), Math.min(...latitudes), Math.max(...longitudes), Math.max(...latitudes)],
            {padding: {top: 70, bottom: 70, left: 220, right: 220}, maxZoom: 9, duration: 0});
        // Only when the aircraft changes, which mounts this again.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [map]);

    return null;
}
