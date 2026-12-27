import React from 'react';
import type {FeatureCollection, LineString} from "geojson";
import {Layer, Marker, Source} from "react-map-gl/maplibre";
import {Box} from "@mui/material";
import type {SetFocus} from "@/hooks/useConflictFocus";
import {getConflictColor, getPairText, getPathStyle, getTimeToConflict, isMaybe} from "@/lib/conflicts";
import type {ConflictPair} from "@/lib/conflicts";

/** The paths to each conflict, and a ring where it is. Less urgent ones are thin, or only shown when pointed at. */
export default function ConflictLayers({pairs, focused, onFocus}: {
    pairs: ConflictPair[],
    /** If set, only these are drawn. */
    focused?: ConflictPair[],
    onFocus: SetFocus,
}) {

    const drawn = focused ?? pairs.filter((pair) => getPathStyle(pair) !== 'NONE');
    const isThick = (pair: ConflictPair) => Boolean(focused) || getPathStyle(pair) === 'THICK';

    const tracks: FeatureCollection<LineString> = {
        type: 'FeatureCollection',
        features: drawn.flatMap((pair) => pair.aircraft.map((aircraft) => ({
            type: 'Feature',
            properties: {color: getConflictColor(pair), maybe: isMaybe(pair) || Boolean(pair.acknowledged), thick: isThick(pair)},
            geometry: {type: 'LineString', coordinates: aircraft.track},
        }))),
    };

    return (
        <>
            <Source id="tracks" type="geojson" data={tracks}>
                <Layer id="maybe-tracks" type="line" filter={['get', 'maybe']}
                       paint={{
                           'line-color': ['get', 'color'],
                           'line-width': ['case', ['get', 'thick'], 2, 1],
                           'line-opacity': ['case', ['get', 'thick'], 1, 0.6],
                           'line-dasharray': [4, 4],
                       }}/>
                <Layer id="tracks" type="line" filter={['!', ['get', 'maybe']]}
                       paint={{
                           'line-color': ['get', 'color'],
                           'line-width': ['case', ['get', 'thick'], 2.5, 1],
                           'line-opacity': ['case', ['get', 'thick'], 1, 0.7],
                       }}/>
            </Source>
            {drawn.map((pair) => {
                if (!pair.point) return null;

                return (
                    <Marker key={pair.key} longitude={pair.point[0]} latitude={pair.point[1]}>
                        <Box title={getPairText(pair)}
                             onPointerEnter={() => onFocus([pair.key])} onPointerLeave={() => onFocus(undefined)}
                             sx={{
                                 position: 'relative',
                                 width: 9,
                                 height: 9,
                                 border: `1.5px solid ${getConflictColor(pair)}`,
                                 borderRadius: '50%',
                                 bgcolor: '#111',
                                 // Easier to point at.
                                 '&::before': {content: '""', position: 'absolute', inset: '-7px',},
                             }}>
                            {focused && <Box sx={{
                                position: 'absolute',
                                left: 12,
                                top: -5,
                                pointerEvents: 'none',
                                whiteSpace: 'nowrap',
                                fontSize: 12,
                                fontWeight: 'bold',
                                lineHeight: '16px',
                                color: getConflictColor(pair),
                                textShadow: '0 0 2px black, 0 0 2px black, 0 0 2px black',
                            }}>{getTimeToConflict(pair)}</Box>}
                        </Box>
                    </Marker>
                );
            })}
        </>
    );
}
