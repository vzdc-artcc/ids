import type {PaddingOptions} from "maplibre-gl";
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

/** Where a map starts: the whole boundary, or the Washington area without one (or with an empty one). */
export const getInitialView = (boundary: FeatureCollection<Polygon> | undefined, padding: number | PaddingOptions) => {
    const bounds = boundary && getBounds(boundary);
    return bounds
        ? {bounds, fitBoundsOptions: {padding}}
        : {longitude: -77, latitude: 37, zoom: 5};
}

/**
 * The smallest [west, south, east, north] around all polygons. Undefined without any point, e.g. when the boundary
 * service answers with no features, since a map can't fit infinite bounds.
 */
export const getBounds = (boundary: FeatureCollection<Polygon>): [number, number, number, number] | undefined => {
    const points = boundary.features.flatMap(({geometry}) => geometry.coordinates[0] ?? []);
    if (points.length === 0) return undefined;
    const longitudes = points.map(([longitude]) => longitude);
    const latitudes = points.map(([, latitude]) => latitude);

    return [Math.min(...longitudes), Math.min(...latitudes), Math.max(...longitudes), Math.max(...latitudes)];
}
