import prisma from "@/lib/prisma";
import {getVnasFacilityId, type RadarArea} from "@/lib/vnas";

/**
 * The areas to show on the page of a TRACON: its own one, the other areas of the same vNAS facility, the facilities
 * with a sector that borders any of these, and the enroute facilities.
 */
export const getRadarAreas = async (facilityId: string): Promise<RadarArea[]> => {
    const ownId = getVnasFacilityId(facilityId);
    const sameFacility = {OR: [{facilityId: ownId}, {facilityId: {startsWith: `${ownId}-`}}]};

    const radars = await prisma.radar.findMany({
        where: {
            OR: [
                {isEnrouteFacility: true},
                sameFacility,
                {sectors: {some: {borderingSectors: {some: {radar: sameFacility}}}}},
            ],
        },
        select: {
            facilityId: true,
            sectors: {select: {identifier: true, frequency: true}},
        },
        orderBy: [{isEnrouteFacility: 'asc'}, {facilityId: 'asc'}],
    });

    const getRank = ({id}: RadarArea) => id === facilityId ? 0 : getVnasFacilityId(id) === ownId ? 1 : 2;

    return radars
        .map(({facilityId, sectors}) => ({id: facilityId, sectors}))
        .sort((a, b) => getRank(a) - getRank(b));
}
