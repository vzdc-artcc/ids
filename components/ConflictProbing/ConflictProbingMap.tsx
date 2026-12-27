'use client';
import React, {useState} from 'react';
import {Aircraft, AlertAircraft, ConflictProbingBoundary} from "@/types/conflict-probing";
import {Box} from "@mui/material";
import Map, {Marker, ViewState} from "react-map-gl/maplibre";
import {AirplanemodeActive, Circle} from "@mui/icons-material";
import 'maplibre-gl/dist/maplibre-gl.css';
import {useMountedWhileVisible} from "@/hooks/useMountedWhileVisible";
import {getBounds, getInitialView} from "@/lib/boundary";
import BoundaryLayers from "@/components/ConflictProbing/BoundaryLayers";
import ConflictLabels from "@/components/ConflictProbing/ConflictLabels";
import RouteDeviations from "@/components/ConflictProbing/RouteDeviations";
import ConflictLayers from "@/components/ConflictProbing/ConflictLayers";
import {getAircraftInConflict, getConflictColor, getKeysOf, isMaybe, TRAFFIC_COLOR} from "@/lib/conflicts";
import type {SetFocus} from "@/hooks/useConflictFocus";
import type {ConflictPair} from "@/lib/conflicts";

export type MapOptions = {
    showAlertsOnly: boolean;
    showPredictions: boolean;
    showNonAlertDatablocks: boolean;
    showCurrentFlightLevel: boolean
    showFlightPlanAltitude: boolean;
    showVerticalSpeed: boolean;
    showGroundSpeed: boolean;
    showNextWaypoint: boolean;
}

export default function ConflictProbingMap({alerts, nonAlerts, boundary, mapOptions, pairs, focused, onFocus}: {
    alerts: AlertAircraft[];
    nonAlerts: Aircraft[],
    boundary: ConflictProbingBoundary | undefined,
    mapOptions: MapOptions,
    pairs: ConflictPair[],
    /** The rest is faded. */
    focused: ConflictPair[] | undefined,
    onFocus: SetFocus,
}) {

    const bounds = boundary && getBounds(boundary);

    // The map is destroyed while its viewer is hidden, so remember where it was.
    const showMap = useMountedWhileVisible();
    const [viewState, setViewState] = useState<ViewState>();

    const labeledNonAlerts = mapOptions.showNonAlertDatablocks && !mapOptions.showAlertsOnly ? nonAlerts : [];
    const details = new globalThis.Map([...alerts, ...labeledNonAlerts]
        .map((aircraft) => [aircraft.callsign, getDetails(aircraft, mapOptions)]));

    const isFaded = (callsign: string) => Boolean(focused) && !focused?.some(({callsigns}) => callsigns.includes(callsign));
    const shown = new globalThis.Map(getAircraftInConflict(focused ?? pairs).map(({aircraft, pair}) => [aircraft.callsign, pair]));

    const alertPoints = alerts.map((aircraft) => {
        const conflict = shown.get(aircraft.callsign) ?? aircraft;
        return <React.Fragment key={`alert-aircraft-${aircraft.callsign}`}>
            <Marker
                key={`ac-${aircraft.callsign}`}
                longitude={aircraft.longitude}
                latitude={aircraft.latitude}
                anchor="center"
            >
                <Box sx={{position: 'relative', opacity: isFaded(aircraft.callsign) ? 0.25 : 1,}}>
                    <Box
                        onPointerEnter={() => onFocus(getKeysOf(pairs, aircraft.callsign))}
                        onPointerLeave={() => onFocus(undefined)}
                        sx={{
                            position: 'absolute',
                            left: '50%',
                            top: '50%',
                            transform: 'translate(-50%, -50%)',
                            // Easier to point at.
                            p: '4px',
                            lineHeight: 0,
                        }}
                    >
                        <AirplanemodeActive sx={{
                            color: getConflictColor(conflict),
                            fontSize: isMaybe(conflict) ? 12 : 16,
                            transform: `rotate(${aircraft.heading}deg)`
                        }}/>
                    </Box>
                </Box>
            </Marker>
        </React.Fragment>;
    });

    const nonAlertPoints = nonAlerts.map((aircraft) => (
        <div key={`nonalert-aircraft-${aircraft.callsign}`}>
            {mapOptions.showPredictions && aircraft.p_steps
                .filter((s) => s.mins % 2 < 1)
                .map((step, i) => (
                    <Marker
                        key={`ac-${aircraft.callsign}-step-${step.mins || i}`}
                        longitude={step.longitude}
                        latitude={step.latitude}
                        anchor="center"
                    >
                        <Circle sx={{color: TRAFFIC_COLOR, fontSize: 2,}}/>
                    </Marker>
                ))}
            <Marker
                key={`ac-${aircraft.callsign}`}
                longitude={aircraft.longitude}
                latitude={aircraft.latitude}
                anchor="center"
            >
                <Box sx={{position: 'relative', pointerEvents: 'none', opacity: focused ? 0.35 : 1,}}>
                    <Box
                        sx={{
                            position: 'absolute',
                            left: '50%',
                            top: '50%',
                            transform: 'translate(-50%, -50%)',
                            lineHeight: 0,
                        }}
                    >
                        <AirplanemodeActive
                            sx={{color: TRAFFIC_COLOR, fontSize: 14, transform: `rotate(${aircraft.heading}deg)`}}/>
                    </Box>
                </Box>
            </Marker>
        </div>
    ));

    const pointsToShow = mapOptions.showAlertsOnly ? alertPoints : [...alertPoints, ...nonAlertPoints];

    return (
        <Box onPointerLeave={() => onFocus(undefined)} sx={{position: 'absolute', width: '100%', left: 0, height: '60vh',}}>
            {showMap && <Map
                    style={{width: '100%', height: '100%'}}
                    mapStyle="https://basemaps.cartocdn.com/gl/dark-matter-nolabels-gl-style/style.json"
                    initialViewState={viewState ?? getInitialView(boundary, 24)}
                    onMoveEnd={(e) => setViewState(e.viewState)}
                >
                    {boundary && <BoundaryLayers boundary={boundary}/>}
                    <RouteDeviations aircraft={(mapOptions.showAlertsOnly ? alerts : [...alerts, ...nonAlerts])
                        .filter(({callsign}) => !isFaded(callsign))}/>
                    <ConflictLayers pairs={pairs} focused={focused} onFocus={onFocus}/>
                    {pointsToShow}
                    <ConflictLabels pairs={focused ?? pairs} others={focused ? [] : labeledNonAlerts} details={details} sideWidth={0}/>

                    {bounds && <Marker
                        longitude={bounds[0]}
                        latitude={bounds[1]}
                        anchor="top-left"
                    >
                        <Box
                            sx={{
                                color: 'red',
                                fontSize: 10,
                                whiteSpace: 'nowrap',
                                pointerEvents: 'none',
                                userSelect: 'none',
                                fontWeight: 'bold',
                            }}
                        >
                            VATSIM
                        </Box>
                    </Marker>}
                </Map>}
        </Box>
    );
}

const formatVerticalSpeed = (vs: number) => (vs < 0 ? `▼ ${Math.abs(vs)}` : `▲ ${vs}`);

/** The lines below the callsign in a data block. */
const getDetails = (aircraft: Aircraft | AlertAircraft, mapOptions: MapOptions) => {
    const lines = [
        [
            mapOptions.showCurrentFlightLevel && `FL${Math.floor(aircraft.altitude / 100)}`,
            mapOptions.showVerticalSpeed && `${formatVerticalSpeed(aircraft.vertical_speed)} fpm`,
        ].filter(Boolean).join(' | '),
        mapOptions.showFlightPlanAltitude && `CRZ FL${Math.floor(aircraft.cruising_altitude / 100)}`,
        mapOptions.showGroundSpeed && `${aircraft.ground_speed} kt`,
        mapOptions.showNextWaypoint && aircraft.current_route_segment[1].name,
    ].filter((line) => typeof line === 'string' && line !== '') as string[];

    return lines.length > 0 && aircraft.above_assigned_altitude ? ['ABOVE ASSIGNED ALT', ...lines] : lines;
}
