'use client';
import React, {useState} from 'react';
import Map, {Marker, ViewState} from "react-map-gl/maplibre";
import {Box, Button, Typography} from "@mui/material";
import {AirplanemodeActive} from "@mui/icons-material";
import 'maplibre-gl/dist/maplibre-gl.css';
import {fetchConflictAlerts} from "@/actions/conflictProbing";
import ConflictLabels from "@/components/ConflictProbing/ConflictLabels";
import ConflictLayers from "@/components/ConflictProbing/ConflictLayers";
import RouteDeviations from "@/components/ConflictProbing/RouteDeviations";
import ConflictList from "@/components/ConflictProbing/ConflictList";
import AcknowledgedConflicts from "@/components/ConflictProbing/AcknowledgedConflicts";
import {useAcknowledgments} from "@/hooks/useAcknowledgments";
import {useConflictFocus} from "@/hooks/useConflictFocus";
import BoundaryLayers from "@/components/ConflictProbing/BoundaryLayers";
import {useConflictProbingBoundary} from "@/hooks/useConflictProbingBoundary";
import {useMountedWhileVisible} from "@/hooks/useMountedWhileVisible";
import {useServerQuery} from "@/hooks/useServerQuery";
import {getInitialView} from "@/lib/boundary";
import {
    getConfidenceText,
    getConflictColor,
    getAircraftInConflict,
    getKeysOf,
    getTimeToConflict,
    isMaybe
} from "@/lib/conflicts";

const SIDE_WIDTH = 122;
// The list is at the right.
const PADDING = {left: 6, right: SIDE_WIDTH + 4, top: 8, bottom: 16};

/** Shows only the aircraft in a conflict. The map of the viewer has the others. */
export default function ConflictMinimap() {

    const {data, failed} = useServerQuery('conflict-alerts', fetchConflictAlerts, {interval: 5000});
    const {boundary, settled} = useConflictProbingBoundary();
    const showMap = useMountedWhileVisible() && settled;
    const [viewState, setViewState] = useState<ViewState>();
    // A new key resets the map.
    const [resets, setResets] = useState(0);

    // Old positions are worse than none.
    const problem = failed ? 'CONFLICTS UNAVAILABLE' : data?.isOld ? 'CONFLICTS OUT OF DATE' : undefined;
    const {pairs, toggle} = useAcknowledgments(problem ? undefined : data?.alerts, (data?.timestamp ?? 0) * 1000);
    const {focused, setFocus} = useConflictFocus(pairs);
    const active = pairs.filter(({acknowledged}) => !acknowledged);

    return (
        // An aircraft or row that disappears under the pointer doesn't get its own event.
        <Box onPointerLeave={() => setFocus(undefined)} sx={{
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
                dragRotate={false}
                touchPitch={false}
                onLoad={(e) => e.target.touchZoomRotate.disableRotation()}
                keyboard={false}
                attributionControl={{
                    compact: true,
                    customAttribution: ['VATSIM ONLY', `© ${new Date().getFullYear()} vZDC`],
                }}
            >
                {boundary && <BoundaryLayers boundary={boundary}/>}
                <RouteDeviations aircraft={getAircraftInConflict(focused ?? pairs).map(({aircraft}) => aircraft)}/>
                <ConflictLayers pairs={pairs} focused={focused} onFocus={setFocus}/>
                {getAircraftInConflict(pairs).map(({aircraft}) => (
                    <Marker key={aircraft.callsign} longitude={aircraft.longitude} latitude={aircraft.latitude}>
                        <AirplanemodeActive
                            onPointerEnter={() => setFocus(getKeysOf(pairs, aircraft.callsign))}
                            onPointerLeave={() => setFocus(undefined)}
                            titleAccess={[
                                `${aircraft.callsign} FL${Math.round(aircraft.altitude / 100)}`,
                                `${isMaybe(aircraft) ? 'possible ' : ''}conflict with ${aircraft.conflicting_callsign}: ${getTimeToConflict(aircraft)}`,
                                getConfidenceText(aircraft),
                            ].filter(Boolean).join(', ')}
                            sx={{
                                display: 'block',
                                fontSize: 15,
                                opacity: focused && !focused.some(({callsigns}) => callsigns.includes(aircraft.callsign)) ? 0.25 : 1,
                                color: getConflictColor(aircraft),
                                transform: `rotate(${aircraft.heading}deg)`,
                            }}/>
                    </Marker>
                ))}
                <ConflictLabels pairs={focused ?? pairs} sideWidth={SIDE_WIDTH}/>
            </Map>}
            {(problem || (data && pairs.length === 0)) && <Typography
                variant="subtitle2" color={problem ? 'orange' : undefined}
                sx={{fontSize: 12, position: 'absolute', top: 2, left: 6, pointerEvents: 'none',}}>
                {problem ?? 'NO CONFLICTS'}
            </Typography>}
            <Box sx={{
                position: 'absolute',
                top: 0,
                right: 0,
                width: SIDE_WIDTH,
                maxHeight: 'calc(100% - 14px)',
                overflowX: 'hidden',
                overflowY: 'auto',
                scrollbarWidth: 'thin',
                bgcolor: 'rgba(0, 0, 0, 0.5)',
            }}>
                <ConflictList pairs={active} onToggle={toggle} focused={focused} onFocus={setFocus} small/>
                <AcknowledgedConflicts pairs={pairs} onToggle={toggle} onFocus={setFocus}/>
            </Box>
            {viewState && <Button size="small" variant="contained" color="inherit"
                                  sx={{position: 'absolute', bottom: 18, left: 4, minWidth: 0, py: 0,}}
                                  onClick={() => {
                                      setViewState(undefined);
                                      setResets((n) => n + 1);
                                  }}>RESET</Button>}
        </Box>
    );
}
