import React from 'react';
import {Layer, Source} from "react-map-gl/maplibre";
import {ConflictProbingBoundary} from "@/types/conflict-probing";
import {getOutside} from "@/lib/boundary";

/** Darkens where no aircraft are probed, and half as much where only those at some altitudes are. */
export default function BoundaryLayers({boundary}: { boundary: ConflictProbingBoundary }) {
    return (
        <>
            <Source id="outside" type="geojson" data={getOutside(boundary)}>
                <Layer id="outside" type="fill" paint={{'fill-color': 'black', 'fill-opacity': 0.3}}/>
            </Source>
            <Source id="boundary" type="geojson" data={boundary}>
                <Layer id="boundary-high" type="line" filter={['!=', ['get', 'structure'], 'LOW']}
                       paint={{'line-color': 'gray', 'line-width': 1.5}}/>
                <Layer id="boundary-low" type="line" filter={['==', ['get', 'structure'], 'LOW']}
                       paint={{'line-color': 'gray', 'line-width': 1.5, 'line-dasharray': [3, 2]}}/>
            </Source>
        </>
    );
}
