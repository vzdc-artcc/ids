/** The parts of the VATSIM data feed that the websocket server forwards. Keep in sync with vzdc_ids_websocket/server.js. */
export type VatsimAtis = {
    callsign: string,
    atis_code: string | null,
    text_atis: string[] | null,
}

export type VatsimFeed = {
    general: {
        update_timestamp: string,
    },
    atis: VatsimAtis[],
}

/** The parts of a flight plan in the VATSIM data feed that the IDS uses. */
export type VatsimFlightPlan = {
    /** The type designator, like "B738". */
    aircraft_short: string,
    departure: string,
    arrival: string,
    /** In feet, but pilots can also file "FL350" or "350". */
    altitude: string,
    route: string,
}
