'use client';
import React, {useState} from 'react';
import type {FeatureCollection, LineString, Point} from "geojson";
import Map, {Layer, Marker, Source, ViewState} from "react-map-gl/maplibre";
import {Box, Button, Typography} from "@mui/material";
import {AirplanemodeActive, Close} from "@mui/icons-material";
import 'maplibre-gl/dist/maplibre-gl.css';
import {fetchConflictAlerts} from "@/actions/conflictProbing";
import BoundaryLayers from "@/components/ConflictProbing/BoundaryLayers";
import {useConflictProbingBoundary} from "@/hooks/useConflictProbingBoundary";
import {useMountedWhileVisible} from "@/hooks/useMountedWhileVisible";
import {useServerQuery} from "@/hooks/useServerQuery";
import {getBounds, getInitialView} from "@/lib/boundary";
import {getConflictPoints, getLabelSide, getTimeToConflict} from "@/lib/conflicts";
import type {ConflictAlert, ConflictProbingBoundary} from "@/types/conflict-probing";

const PADDING = 14;

// Offsets from the aircraft, in the order that they are tried. An anchor is the side of the text that is at the aircraft.
const ABOVE_AND_BELOW = ['bottom', [0, -0.8], 'top', [0, 0.8]] as const;
const LABEL_LEFT = ['right', [-0.8, 0], ...ABOVE_AND_BELOW, 'left', [0.8, 0]];
const LABEL_RIGHT = ['left', [0.8, 0], ...ABOVE_AND_BELOW, 'right', [-0.8, 0]];

const getColor = ({conflict_level}: Pick<ConflictAlert, 'conflict_level'>) => conflict_level === 'RED' ? '#ff4444' : 'orange';

/** Shows only the aircraft in a conflict, as the map is small. The other aircraft are on the map of the viewer. */
export default function ConflictMinimap() {

    const {data: alerts, failed} = useServerQuery('conflict-alerts', fetchConflictAlerts, {interval: 5000});
    const {boundary, settled} = useConflictProbingBoundary();
    const showMap = useMountedWhileVisible() && settled;
    const [viewState, setViewState] = useState<ViewState>();
    // A new key puts the map back to its start.
    const [resets, setResets] = useState(0);

    // Old positions are worse than none.
    const shown = failed ? [] : alerts ?? [];

    return (
        <Box sx={{
            position: 'relative',
            height: '100%',
            overflow: 'hidden',
            '& .maplibregl-ctrl-attrib.maplibregl-compact': {
                m: 0,
                p: 0,
                pr: 0.5,
                minHeight: 0,
                background: 'none',
                fontSize: 9,
                lineHeight: 1.4,
                '& .maplibregl-ctrl-attrib-button': {display: 'none',},
                '& .maplibregl-ctrl-attrib-inner': {display: 'block', color: 'gray', '& a': {color: 'gray',},},
            },
        }}>
            {showMap && <Map
                key={resets}
                style={{width: '100%', height: '100%'}}
                mapStyle="https://basemaps.cartocdn.com/gl/dark-matter-nolabels-gl-style/style.json"
                initialViewState={viewState ?? getInitialView(boundary, PADDING)}
                // Only when moved by hand, and not by a resize.
                onMoveEnd={(e) => e.originalEvent && setViewState(e.viewState)}
                // The page scrolls here too. Double-click zooms in, and with shift it zooms out.
                scrollZoom={false}
                dragRotate={false}
                attributionControl={{
                    compact: true,
                    customAttribution: ['VATSIM ONLY', `© ${new Date().getFullYear()} vZDC`],
                }}
            >
                {boundary && <BoundaryLayers boundary={boundary}/>}
                <AlertLayers alerts={shown} boundary={boundary}/>
                {getConflictPoints(shown).map(({key, longitude, latitude, conflict_level}) => (
                    <Marker key={key} longitude={longitude} latitude={latitude} style={{pointerEvents: 'none',}}>
                        <Close sx={{display: 'block', fontSize: 14, color: getColor({conflict_level}),}}/>
                    </Marker>
                ))}
                {shown.map((aircraft) => (
                    <Marker key={aircraft.callsign} longitude={aircraft.longitude} latitude={aircraft.latitude}>
                        <AirplanemodeActive
                            titleAccess={`${aircraft.callsign} FL${Math.round(aircraft.altitude / 100)}, conflict with ${aircraft.conflicting_callsign}: ${getTimeToConflict(aircraft)}`}
                            sx={{
                                display: 'block',
                                fontSize: 14,
                                color: getColor(aircraft),
                                transform: `rotate(${aircraft.heading}deg)`,
                            }}/>
                    </Marker>
                ))}
            </Map>}
            <Typography variant="h6" color={failed ? 'orange' : undefined}
                        sx={{position: 'absolute', top: 0, left: 0, pointerEvents: 'none',}}>
                {failed ? 'CONFLICTS UNAVAILABLE' : alerts && (alerts.length ? 'CONFLICTS' : 'NO CONFLICTS')}
            </Typography>
            {viewState && <Button size="small" variant="contained" color="inherit"
                                  sx={{position: 'absolute', top: 4, right: 4, minWidth: 0, py: 0,}}
                                  onClick={() => {
                                      setViewState(undefined);
                                      setResets((n) => n + 1);
                                  }}>RESET</Button>}
        </Box>
    );
}

/** The tracks and labels. The map moves labels to where they do not cover each other. */
function AlertLayers({alerts, boundary}: { alerts: ConflictAlert[], boundary: ConflictProbingBoundary | undefined }) {

    const bounds = boundary ? getBounds(boundary) : [-180, -90, 180, 90];

    const tracks: FeatureCollection<LineString> = {
        type: 'FeatureCollection',
        features: alerts.map((aircraft) => ({
            type: 'Feature',
            properties: {color: getColor(aircraft)},
            geometry: {type: 'LineString', coordinates: aircraft.track},
        })),
    };
    const labels: FeatureCollection<Point> = {
        type: 'FeatureCollection',
        features: alerts.map((aircraft) => ({
            type: 'Feature',
            properties: {
                color: getColor(aircraft),
                text: `${aircraft.callsign} ${getTimeToConflict(aircraft)}`,
                side: getLabelSide(aircraft, bounds),
                // The most urgent ones get their place first.
                order: aircraft.conflict_time_minutes_ahead + (aircraft.conflict_level === 'RED' ? 0 : 100),
            },
            geometry: {type: 'Point', coordinates: [aircraft.longitude, aircraft.latitude]},
        })),
    };

    return (
        <>
            <Source id="tracks" type="geojson" data={tracks}>
                <Layer id="tracks" type="line"
                       paint={{'line-color': ['get', 'color'], 'line-width': 1, 'line-opacity': 0.8}}/>
            </Source>
            <Source id="labels" type="geojson" data={labels}>
                <Layer id="labels" type="symbol"
                       layout={{
                           'text-field': ['get', 'text'],
                           'text-font': ['Open Sans Bold'],
                           'text-size': 11,
                           'text-max-width': 100,
                           'text-variable-anchor-offset': ['match', ['get', 'side'], 'left', ['literal', LABEL_LEFT], ['literal', LABEL_RIGHT]],
                           'text-justify': 'auto',
                           // Rather on top of each other than missing.
                           'text-overlap': 'always',
                           'symbol-sort-key': ['get', 'order'],
                       }}
                       paint={{'text-color': ['get', 'color'], 'text-halo-color': 'black', 'text-halo-width': 1.5}}/>
            </Source>
        </>
    );
}
