'use server';

import prisma from "@/lib/prisma";
import {RadarSector} from "@/generated/prisma/client";

export type SectorStatus = {
    sector: RadarSector,
    consolidatedTo: RadarSector | null,
    open: boolean,
}

/** The status of every sector of the airport's primary radar, or null if the airport has no primary radar. */
export const getAirportRelatedConsolidations = async (icao: string): Promise<SectorStatus[] | null> => {

    const primaryRadar = await prisma.radar.findFirst({
        where: {
            airportsPrimary: {
                some: {
                    icao,
                },
            },
        },
        include: {
            sectors: {
                orderBy: {
                    identifier: 'asc',
                },
                include: {
                    primarySectors: true,
                    secondarySectors: {
                        include: {
                            primarySector: true,
                        },
                    },
                },
            },
        },
    });

    if (!primaryRadar) {
        return null;
    }

    return primaryRadar.sectors.map(({primarySectors: ownConsolidation, secondarySectors: consolidations, ...sector}) => ({
        sector,
        consolidatedTo: ownConsolidation ? null : consolidations[0]?.primarySector ?? null,
        open: !!ownConsolidation,
    }));
}
