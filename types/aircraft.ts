export type AircraftType = {
    designator: string,
    aircraftClass: string,
    /** Like "2 JET", or empty for types such as gliders. */
    engines: string,
    /** The FAA weight class. */
    weight: string,
    /** The consolidated wake turbulence category, A to I. */
    cwt: string,
    icaoWake: string,
    /** The same runway separation category, I to III. */
    srs: string,
    lahso: string,
    singlePilotMilitaryJet: boolean,
    /** The best known one first. */
    models: string[],
}
