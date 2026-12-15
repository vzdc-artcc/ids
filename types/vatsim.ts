/** The parts of the VATSIM data feed that the websocket server forwards. Keep in sync with vzdc_ids_websocket/server.js. */
export type VatsimController = {
    callsign: string,
    frequency: string,
    facility: number,
}

export type VatsimAtis = {
    callsign: string,
    atis_code: string | null,
    text_atis: string[] | null,
}

export type VatsimFeed = {
    general: {
        update_timestamp: string,
    },
    controllers: VatsimController[],
    atis: VatsimAtis[],
}
