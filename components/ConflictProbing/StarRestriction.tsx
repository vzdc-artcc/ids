import React from 'react';
import {getRestrictions} from "@/lib/conflicts";
import type {StarCrossing} from "@/types/conflict-probing";

/** Like on a chart: a line below is at or above, and a line above is at or below. */
export default function StarRestriction({crossing, svg, short}: {
    crossing: StarCrossing,
    svg?: boolean,
    /** Only the lowest altitude, where it probably levels off. */
    short?: boolean,
}) {
    const Tag = svg ? 'tspan' : 'span';
    return getRestrictions(crossing).slice(0, short ? 1 : undefined).map(({level, line}, i) => (
        <React.Fragment key={line}>{i > 0 && ' '}<Tag style={{textDecoration: line}}>{level}</Tag></React.Fragment>
    ));
}
