import prisma from "@/lib/prisma";

// Read for every request: a build must not store the list.
export const dynamic = 'force-dynamic';

/** The sectors that the website offers for the splits of an event. The IDs are the ones that ASX maps to its airspace. */
export async function GET() {

    const sectors = await prisma.radarSector.findMany({
        where: {
            radar: {
                facility: {
                    hiddenFromPicker: false,
                },
            },
        },
        select: {
            id: true,
            identifier: true,
            frequency: true,
            radar: {
                select: {
                    facilityId: true,
                    isEnrouteFacility: true,
                },
            },
        },
        orderBy: [
            {radar: {facility: {order: 'asc'}}},
            {radar: {facilityId: 'asc'}},
            {identifier: 'asc'},
        ],
    });

    return Response.json(sectors.map(({radar, ...sector}) => ({
        ...sector,
        facilityId: radar.facilityId,
        isEnroute: radar.isEnrouteFacility,
    })));
}
