import type {FeatureCollection, Polygon} from "geojson";

const WORLD = [[-180, -90], [180, -90], [180, 90], [-180, 90], [-180, -90]];

/** Everything outside of each polygon. What is outside of several polygons is covered several times. */
export const getOutside = (boundary: FeatureCollection<Polygon>): FeatureCollection<Polygon> => ({
    type: 'FeatureCollection',
    features: boundary.features.map(({geometry}) => ({
        type: 'Feature',
        properties: {},
        geometry: {type: 'Polygon', coordinates: [WORLD, geometry.coordinates[0]]},
    })),
});

/** Where a map starts: the whole boundary, or the Washington area without one. */
export const getInitialView = (boundary: FeatureCollection<Polygon> | undefined, padding: number) => boundary
    ? {bounds: getBounds(boundary), fitBoundsOptions: {padding}}
    : {longitude: -77, latitude: 37, zoom: 5};

/** The smallest [west, south, east, north] around all polygons. */
export const getBounds = (boundary: FeatureCollection<Polygon>): [number, number, number, number] => {
    const points = boundary.features.flatMap(({geometry}) => geometry.coordinates[0]);
    const longitudes = points.map(([longitude]) => longitude);
    const latitudes = points.map(([, latitude]) => latitude);

    return [Math.min(...longitudes), Math.min(...latitudes), Math.max(...longitudes), Math.max(...latitudes)];
}
