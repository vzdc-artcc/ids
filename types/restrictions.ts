export type SectorConfig = 'full' | '3way' | '2way' | 'single';

/** The aircraft types that the SOP has separate restrictions for: turboprop, piston, and jet. */
export type SopAircraft = 'jet' | 'tp' | 'pn';

/** One line of a restriction table, with the text exactly as printed. */
export type SopRow = {
    /** G: sector given, R: sector received, X: exit restrictions, C: a 2-way or 3-way configuration. */
    table: string,
    for: string,
    routing: string,
    restriction: string,
    from: string,
    to: string,
    /** Only for table C. */
    config?: string,
}

export type DescendVia = {
    airport: string,
    star: string,
    /** The transitions it is for, like "BKW/HVQ". Empty if it is for all of them. */
    via: string,
    bottom: number,
    joinBy: string,
    handoff: string,
    /** The sectors whose "D/V" handoff it is for, if the STAR has a join-by fix for each transition. */
    sectors?: string[],
}

/** What restrictions/sop_extract.py reads from the SOP, without the parts that the IDS does not use. */
export type SopData = {
    doc: { id: string, effective: string },
    sectors: { id: string, name: string }[],
    facilities: Record<string, string>,
    /** The sectors that each position has. */
    configs: Record<SectorConfig, Record<string, string[]>>,
    /** The sector that has the airspace of an approach control while it is closed. */
    terminalAssumed: Record<string, Record<string, string>>,
    descendVia: DescendVia[],
    rows: SopRow[],
}

/** The fixes and airways of a filed route. */
export type FiledRoute = {
    filed: string[],
    /** Also has the fixes that are crossed on an airway: "SAWED Q108 SIE" becomes "SAWED Q108 KALDA Q108 ... SIE". */
    flown: string[],
}

export type FlightOptions = {
    destination: string,
    route: FiledRoute,
    config: SectorConfig,
    aircraft?: SopAircraft,
    /** The sector or facility that the aircraft comes from. */
    origin: string,
    /** The filed altitude in hundreds of feet. */
    altitude?: number,
    /** Also match routes that have other fixes in between. */
    loose: boolean,
}

export type HandoffRestriction = {
    text: string,
    /** The "for" column, if it says more than the airport, like "KEWR TP". */
    qualifier?: string,
    descendVia: DescendVia[],
}

export type PathHandoff = {
    from: string,
    /** The facility whose traffic it is for, like "ZTL". */
    traffic?: string,
    /** One position works both sectors, so there is no handoff. */
    samePosition: boolean,
    restrictions: HandoffRestriction[],
}

export type PathStep =
    /** Several positions if any of them could have the aircraft. `arrival` is false where a path starts. */
    | { type: 'stop', positions: string[], arrival: boolean }
    | { type: 'handoff', handoffs: PathHandoff[] }
    /** The SOP has nothing that links the sectors before and after this. */
    | { type: 'gap' }
    /** Another path starts after this. */
    | { type: 'or' };

export type HandoffPath = {
    steps: PathStep[],
    /** Handoffs that only apply while some facilities are closed, like "ZNY CLSD/N90 OPEN". */
    conditional: { condition: string, from: string, to: string, restrictions: HandoffRestriction[] }[],
}
