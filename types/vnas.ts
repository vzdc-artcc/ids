/** The parts of the vNAS controller feed that the websocket server forwards. Keep in sync with vzdc_ids_websocket/server.js. */
export type VnasPosition = {
    cid: string,
    /** What the controller is logged in as. The same for all of their positions. */
    callsign: string,
    loginTime: string,
    facilityId: string,
    name: string,
    /** The callsign that belongs to this position, e.g. IAD_M_APP. */
    defaultCallsign: string,
    /** In Hz. */
    frequency: number,
    /** The controller's main position, if they only cover this one from there. */
    coveredBy: string | null,
    /** The names of all sectors that this TRACON position has. Null if vNAS does not tell, like for enroute. */
    covers: string[] | null,
}

export type VnasFeed = {
    positions: VnasPosition[],
}
