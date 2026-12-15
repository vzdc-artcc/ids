'use server';
import prisma from "@/lib/prisma";
import type {RadarSectorWithRadar} from "@/types";

export type BorderingSector = {
    sector: RadarSectorWithRadar;
    status: 'open' | 'consolidated' | 'closed',
    consolidatedTo?: RadarSectorWithRadar;
}

/** Null if the user is not working a primary sector that belongs to this radar. */
export const fetchBorderingSectors = async (userId: string, radarId: string): Promise<BorderingSector[] | null> => {

    const radarConsolidation = await prisma.radarConsolidation.findFirst({
        where: {
            userId,
        },
        select: {
            primarySectorId: true,
            primarySector: {
                select: {
                    radarId: true,
                },
            },
            secondarySectors: {
                select: {
                    id: true,
                },
            },
        },
    });

    if (radarConsolidation?.primarySector.radarId !== radarId) {
        return null;
    }

    const ownSectorIds = [radarConsolidation.primarySectorId, ...radarConsolidation.secondarySectors.map((sector) => sector.id)];

    const sectors = await prisma.radarSector.findMany({
        where: {
            id: {
                notIn: ownSectorIds,
            },
            sectorsThatBorderThisSector: {
                some: {
                    id: {
                        in: ownSectorIds,
                    },
                },
            },
            radar: {
                facility: {
                    hiddenFromPicker: false,
                },
            },
        },
        include: {
            radar: true,
            primarySectors: true,
            secondarySectors: {
                include: {
                    primarySector: {
                        include: {
                            radar: true,
                        },
                    },
                },
            },
        },
        orderBy: {
            identifier: 'asc',
        },
    });

    return sectors.map(({primarySectors: ownConsolidation, secondarySectors: consolidations, ...sector}) => {
        if (ownConsolidation) {
            return {sector, status: 'open'};
        }
        if (consolidations.length > 0) {
            return {sector, status: 'consolidated', consolidatedTo: consolidations[0].primarySector};
        }
        return {sector, status: 'closed'};
    });
}
