import React from 'react';
import type {FeatureCollection, LineString} from "geojson";
import {Layer, Marker, Source} from "react-map-gl/maplibre";
import {Box} from "@mui/material";
import {TRAFFIC_COLOR} from "@/lib/conflicts";
import type {Aircraft} from "@/types/conflict-probing";

const MIN_NM = 1;

/** For aircraft on a heading: a faint line to their route and its next fix, with the distance in NM. */
export default function RouteDeviations({aircraft}: {
    aircraft: Pick<Aircraft, 'callsign' | 'latitude' | 'longitude' | 'route_deviation'>[],
}) {

    const deviations = aircraft.flatMap(({callsign, latitude, longitude, route_deviation: deviation}) =>
        deviation && deviation.nm >= MIN_NM ? [{callsign, from: [longitude, latitude], ...deviation}] : []);

    const lines: FeatureCollection<LineString> = {
        type: 'FeatureCollection',
        features: deviations.map(({from, longitude, latitude, next_waypoint: next}) => ({
            type: 'Feature',
            properties: {},
            geometry: {type: 'LineString', coordinates: [from, [longitude, latitude], [next.longitude, next.latitude]]},
        })),
    };

    return (
        <>
            <Source id="route-deviations" type="geojson" data={lines}>
                <Layer id="route-deviations" type="line"
                       paint={{'line-color': TRAFFIC_COLOR, 'line-width': 1, 'line-opacity': 0.5, 'line-dasharray': [1, 3]}}/>
            </Source>
            {deviations.map(({callsign, from, longitude, latitude, nm}) => (
                <Marker key={callsign} longitude={(from[0] + longitude) / 2} latitude={(from[1] + latitude) / 2}
                        style={{pointerEvents: 'none',}}>
                    <Box sx={{color: TRAFFIC_COLOR, fontSize: 9, lineHeight: 1, textShadow: '0 0 2px black, 0 0 2px black',}}>
                        {Math.round(nm)}
                    </Box>
                </Marker>
            ))}
        </>
    );
}
