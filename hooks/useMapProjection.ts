import {useEffect, useState} from "react";
import {useMap} from "react-map-gl/maplibre";
import type {MapRef} from "react-map-gl/maplibre";
import type {Point} from "@/lib/labelPlacement";

const getView = (map: MapRef) => {
    const {lng, lat} = map.getCenter();
    const {clientWidth: width, clientHeight: height} = map.getContainer();

    return {center: [lng, lat], scale: 512 * 2 ** map.getZoom(), width, height};
}

const toMercator = ([longitude, latitude]: number[]): Point => [
    (longitude + 180) / 360,
    0.5 - Math.log(Math.tan(Math.PI / 4 + latitude * Math.PI / 360)) / (2 * Math.PI),
];

/** Converts between [longitude, latitude] and pixels of the map around it. Updates when the map stops moving. */
export function useMapProjection() {
    const {current: map} = useMap();
    const [view, setView] = useState(() => map && getView(map));

    useEffect(() => {
        if (!map) return;
        const update = () => setView(getView(map));
        map.on('moveend', update);
        return () => {
            map.off('moveend', update);
        };
    }, [map]);

    if (!view) return undefined;

    const {scale, width, height} = view;
    const center = toMercator(view.center);
    const toPixels = (coordinates: number[]): Point => {
        const [x, y] = toMercator(coordinates);
        return [(x - center[0]) * scale + width / 2, (y - center[1]) * scale + height / 2];
    };
    const toCoordinates = ([x, y]: Point): [number, number] => {
        const [mercatorX, mercatorY] = [(x - width / 2) / scale + center[0], (y - height / 2) / scale + center[1]];
        return [mercatorX * 360 - 180, Math.atan(Math.sinh(Math.PI * (1 - 2 * mercatorY))) * 180 / Math.PI];
    };
    return {width, height, toPixels, toCoordinates};
}
