import type {FeatureCollection, Polygon} from "geojson";

export type Aircraft = {
    callsign: string;
    latitude: number;
    longitude: number;
    altitude: number;
    ground_speed: number;
    heading: number;
    departure: string;
    arrival: string;
    route: string;
    cruising_altitude: number;
    vertical_speed: number;
    route_lat_lon: Waypoint[];
    current_route_segment: Waypoint[];
    current_route_segment_deviation_nm: number;
    p_latitude: number;
    p_longitude: number;
    p_altitude: number;
    p_steps: PredictionPoint[];
    // Older versions of the service don't send the optional fields.
    /** It is climbing past the altitude in its flight plan. */
    above_assigned_altitude?: boolean;
    /** Its direction over the ground, if known. */
    track?: number | null;
    /** It is off its route, so only a few minutes along its track are predicted. */
    on_heading?: boolean;
    /** Only on a heading. */
    route_deviation?: RouteDeviation | null;
    /** Set if it is predicted to descend on its STAR. */
    star_descent?: StarDescent | null;
}
/** The nearest point on the route. */
export type RouteDeviation = {
    nm: number;
    latitude: number;
    longitude: number;
    next_waypoint: Waypoint;
}
export type StarDescent = {
    star: string;
    /** The altitude restrictions ahead. */
    crossings: StarCrossing[];
}
/** At or above min_altitude and at or below max_altitude. */
export type StarCrossing = Waypoint & {
    mins: number;
    min_altitude: number | null;
    max_altitude: number | null;
}
export type Waypoint = {
    name: string;
    latitude: number;
    longitude: number;
}
export type PredictionPoint = {
    latitude: number;
    longitude: number;
    altitude: number;
    mins: number;
}
export type ConfidenceReason = {
    callsign: string;
    reason: 'UNKNOWN_DESCENT' | 'CLIMBING_THROUGH' | 'ABOVE_ASSIGNED_ALTITUDE' | 'STAR_DESCENT' | 'STAR_DESCENT_DUE' | 'ON_HEADING' | 'COULD_DESCEND' | 'COULD_CLIMB';
}
export type Conflict = {
    conflicting_callsign: string;
    conflict_time_minutes_ahead: number;
    conflict_level: 'YELLOW' | 'RED';
    /** MAYBE if it depends on a guess. */
    confidence?: 'FIRM' | 'MAYBE';
    confidence_reasons?: ConfidenceReason[];
    /** Where the aircraft will be at that time. */
    p_latitude: number;
    p_longitude: number;
    p_altitude: number;
    /** The path of a level aircraft, if this conflict depends on it starting to climb or descend. */
    p_steps?: PredictionPoint[];
}
/** With its most important conflict, and all of them in `conflicts`. */
export type AlertAircraft = Aircraft & Conflict & {
    conflicts?: Conflict[];
}

/** One aircraft in one conflict, with only what is shown. */
export type ConflictAlert = Pick<AlertAircraft, 'callsign' | 'conflicting_callsign' | 'conflict_level'
    | 'conflict_time_minutes_ahead' | 'confidence' | 'confidence_reasons' | 'latitude' | 'longitude' | 'altitude' | 'heading'> & {
    /** The predicted [longitude, latitude] positions until the conflict. */
    track: [number, number][];
    vertical_speed: number;
    /** Its track, if it is on a heading. */
    heading_track?: number;
    route_deviation?: RouteDeviation | null;
    star_descent?: StarDescent;
    /** Its assigned altitude and route, to see when they change. */
    clearance: string;
    /** Hidden by this controller. */
    acknowledged?: boolean;
    /** Why it is shown again. */
    change?: string;
    /** The predicted [minutes, altitude] until shortly after the conflict. */
    profile: [number, number][];
}

export type ConflictProbingResponse = {
    alerts: AlertAircraft[];
    non_alerts: Aircraft[];
    timestamp: number;
    /** Set by the IDS when the service hasn't updated it for a while. */
    isOld: boolean;
}

export type PredictionReason = 'LEVEL' | 'CLIMB' | 'DESCENT' | 'ASSIGNED' | 'ABOVE_ASSIGNED' | 'STAR_LEVEL' | 'STAR_STEEP';

/** Why an aircraft is predicted where it is. Only for debugging. */
export type ConflictExplanation = {
    callsign: string;
    aircraft_type: string | null;
    departure: string;
    arrival: string;
    route: string;
    latitude: number;
    longitude: number;
    heading: number;
    /** Filed true airspeed. */
    filed_speed: string | null;
    /** Whose usual climb or descent is used: a type, or JET or PROPELLER if unknown. Null if level. */
    performance: string | null;
    /** Without a sign. */
    usual_rate: number | null;
    ground_speed: number;
    altitude: number;
    altimeter: number | null;
    indicated_altitude: number;
    assigned_altitude: number | null;
    above_assigned_altitude: boolean;
    vertical_speed: number;
    average_vertical_speed: number;
    track: number | null;
    course: 'ROUTE' | 'ROUTE_TURNING' | 'DIRECT' | 'HEADING' | 'TURNING';
    next_waypoint: string;
    /** With the distance along the path. */
    remaining_fixes: (Waypoint & { nm: number })[];
    route_deviation: RouteDeviation | null;
    star: string | null;
    star_use: 'NO_STAR' | 'ON_HEADING' | 'LEVEL' | 'FOLLOWED' | 'NO_RESTRICTIONS_AHEAD' | 'CLIMBING' | 'ASSIGNED_ALTITUDE_BELOW';
    crossings: (StarCrossing & { nm: number })[];
    /** When a level aircraft must start down for its STAR. */
    descent_due_minutes: number | null;
    is_inside: boolean;
    is_probed: boolean;
    stages: PredictionStage[];
    steps: ExplainedStep[];
    conflicts: ExplainedConflict[];
    /** The aircraft that get nearest to a conflict without one. */
    nearest: NearestAircraft[];
}
/** A part of the prediction with one reason. */
export type PredictionStage = {
    why: PredictionReason;
    /** The fix of the STAR restriction that causes it. */
    crossing: string | null;
    start_mins: number;
    end_mins: number;
    start_altitude: number;
    end_altitude: number;
    start_ground_speed: number;
    end_ground_speed: number;
    average_rate: number;
    start_nm: number;
    end_nm: number;
    /** Where it starts. */
    latitude: number;
    longitude: number;
    /** The last fix before it (null for the present position), those that it passes, and the next one. */
    fixes: (string | null)[];
}
export type ExplainedStep = PredictionPoint & {
    nm: number;
    ground_speed: number;
    vertical_speed: number;
    why: PredictionReason;
    /** The fix that it flies to. */
    to: string | null;
    nearly_inside: boolean;
}
export type ExplainedConflict = {
    callsign: string;
    /** CONFIRMING is not shown yet. HELD is shown, but wasn't found in the last update. */
    state: 'SHOWN' | 'CONFIRMING' | 'HELD';
    updates_seen: number | null;
    level: 'YELLOW' | 'RED';
    confidence: 'FIRM' | 'MAYBE';
    confidence_reasons: ConfidenceReason[];
    mins: number;
    nm: number;
    altitude_diff: number;
    /** The path of this aircraft, if the conflict depends on it starting to climb or descend. */
    own_steps?: PredictionPoint[] | null;
    /** Where the other aircraft is predicted. */
    steps: PredictionPoint[];
}
export type NearestAircraft = {
    callsign: string;
    mins: number;
    nm: number;
    altitude_diff: number;
    /** Both are outside of the boundary then. */
    is_outside: boolean;
}

export type ConflictProbingConfigResponse = Record<string, unknown>;

/** The area that is probed. Its polygons can overlap, as the area depends on the altitude. */
export type ConflictProbingBoundary = FeatureCollection<Polygon, {
    artcc: string;
    structure: 'LOW' | 'HIGH';
    floor_ft: number | null;
    ceiling_ft: number | null;
}>;
