'use client';
import React, {useState} from 'react';
import type {FeatureCollection, LineString} from "geojson";
import Map, {Layer, Marker, Source, ViewState} from "react-map-gl/maplibre";
import {Box, Button, Typography} from "@mui/material";
import {AirplanemodeActive, Close} from "@mui/icons-material";
import 'maplibre-gl/dist/maplibre-gl.css';
import {fetchConflictAlerts} from "@/actions/conflictProbing";
import AircraftLabels from "@/components/ConflictProbing/AircraftLabels";
import BoundaryLayers from "@/components/ConflictProbing/BoundaryLayers";
import {useConflictProbingBoundary} from "@/hooks/useConflictProbingBoundary";
import {useMountedWhileVisible} from "@/hooks/useMountedWhileVisible";
import {useServerQuery} from "@/hooks/useServerQuery";
import {getInitialView} from "@/lib/boundary";
import {getConflictColor, getConflictPoints, getTimeToConflict} from "@/lib/conflicts";
import type {ConflictAlert} from "@/types/conflict-probing";

const PADDING = 14;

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
                touchZoomRotate={false}
                keyboard={false}
                attributionControl={{
                    compact: true,
                    customAttribution: ['VATSIM ONLY', `© ${new Date().getFullYear()} vZDC`],
                }}
            >
                {boundary && <BoundaryLayers boundary={boundary}/>}
                <Tracks alerts={shown}/>
                {getConflictPoints(shown).map(({key, longitude, latitude, conflict_level}) => (
                    <Marker key={key} longitude={longitude} latitude={latitude} style={{pointerEvents: 'none',}}>
                        <Close sx={{display: 'block', fontSize: 14, color: getConflictColor({conflict_level}),}}/>
                    </Marker>
                ))}
                {shown.map((aircraft) => (
                    <Marker key={aircraft.callsign} longitude={aircraft.longitude} latitude={aircraft.latitude}>
                        <AirplanemodeActive
                            titleAccess={`${aircraft.callsign} FL${Math.round(aircraft.altitude / 100)}, conflict with ${aircraft.conflicting_callsign}: ${getTimeToConflict(aircraft)}`}
                            sx={{
                                display: 'block',
                                fontSize: 14,
                                color: getConflictColor(aircraft),
                                transform: `rotate(${aircraft.heading}deg)`,
                            }}/>
                    </Marker>
                ))}
                <AircraftLabels alerts={shown}/>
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

function Tracks({alerts}: { alerts: ConflictAlert[] }) {

    const tracks: FeatureCollection<LineString> = {
        type: 'FeatureCollection',
        features: alerts.map((aircraft) => ({
            type: 'Feature',
            properties: {color: getConflictColor(aircraft)},
            geometry: {type: 'LineString', coordinates: aircraft.track},
        })),
    };

    return (
        <Source id="tracks" type="geojson" data={tracks}>
            <Layer id="tracks" type="line"
                   paint={{'line-color': ['get', 'color'], 'line-width': 1, 'line-opacity': 0.8}}/>
        </Source>
    );
}
