import React from 'react';
import {getConflictColor, getHorizon, isLevel, isPredictedLevel, OTHER_COLOR} from "@/lib/conflicts";
import type {ConflictPair} from "@/lib/conflicts";
import type {ConflictAlert} from "@/types/conflict-probing";

// Smaller differences than this are not drawn larger than they are.
const MIN_FEET = 3000;
// Few callsigns are longer.
const CALLSIGN_LENGTH = 7;

/** White for a level aircraft that another one climbs or descends into. */
export const getAircraftColor = (pair: ConflictPair, aircraft: ConflictAlert) =>
    isPredictedLevel(aircraft) && !pair.acknowledged && !pair.aircraft.every(isPredictedLevel) ? OTHER_COLOR : getConflictColor(pair);

const getAltitude = ({profile, altitude}: ConflictAlert, minutes: number) => {
    const next = profile.findIndex(([mins]) => mins >= minutes);
    if (next <= 0) return (next === 0 ? profile[0] : profile[profile.length - 1])?.[1] ?? altitude;
    const [[fromTime, from], [toTime, to]] = [profile[next - 1], profile[next]];
    return from + (to - from) * (minutes - fromTime) / (toTime - fromTime);
}

/** The altitudes of both aircraft over time. A dashed line is a guess. */
export default function ConflictPicture({pair, width, height, fontSize, showAltitudes, hub}: {
    pair: ConflictPair,
    width: number,
    height: number,
    fontSize: number,
    showAltitudes?: boolean,
    /** The callsign that is already above the picture. */
    hub?: string,
}) {

    const horizon = getHorizon(pair);
    const aircraft = pair.aircraft.toSorted((a, b) => getAltitude(b, 0) - getAltitude(a, 0));
    const profiles = aircraft.map((ac) => [
        ...ac.profile.filter(([mins]) => mins < horizon),
        [horizon, getAltitude(ac, horizon)],
    ]);
    const altitudes = profiles.flat().map(([, altitude]) => altitude);
    const middle = (Math.min(...altitudes) + Math.max(...altitudes)) / 2;
    const feet = Math.max(Math.max(...altitudes) - Math.min(...altitudes), MIN_FEET);

    const characters = Math.max(CALLSIGN_LENGTH, ...aircraft.map(({callsign}) => callsign.length)) + (showAltitudes ? 5 : 1);
    const left = characters * fontSize * 0.6 + 4;
    const toX = (mins: number) => left + mins / horizon * (width - left - 1);
    const toY = (altitude: number) => height / 2 - (altitude - middle) / feet * (height - 6);
    // Two aircraft at the same altitude would be one line.
    const isSame = aircraft.length === 2 && aircraft.every(isPredictedLevel)
        && Math.abs(getAltitude(aircraft[0], 0) - getAltitude(aircraft[1], 0)) < 100;

    return (
        <svg width={width} height={height} style={{display: 'block', flexShrink: 0,}}>
            {aircraft.map((ac, i) => {
                const offset = isSame ? i * 4 - 2 : 0;
                const isGuess = pair.confidence_reasons?.some(({callsign, reason}) =>
                    callsign === ac.callsign && reason !== 'ON_HEADING');

                return (
                    <g key={ac.callsign}>
                        {ac.callsign !== hub && <text x={left - 4} y={height * (aircraft.length === 1 || hub ? 0.5 : 0.25 + i * 0.5)} textAnchor="end"
                              dominantBaseline="central" fill={getAircraftColor(pair, ac)} fontSize={fontSize} fontFamily="monospace">
                            {ac.callsign}{showAltitudes && ` ${Math.round(getAltitude(ac, 0) / 100)}`}
                            {isLevel(ac) ? '' : ac.vertical_speed > 0 ? '↑' : '↓'}
                        </text>}
                        <polyline points={profiles[i].map(([mins, altitude]) => `${toX(mins)},${toY(altitude) + offset}`).join(' ')}
                                  fill="none" stroke={getAircraftColor(pair, ac)} strokeWidth={1.5}
                                  strokeDasharray={isGuess ? '3 2' : undefined}/>
                    </g>
                );
            })}
        </svg>
    );
}
