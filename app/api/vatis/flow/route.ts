import {NextRequest, NextResponse} from "next/server";
import prisma from "@/lib/prisma";
import {AtisUpdate} from "@/types";

export async function POST(req: NextRequest) {
    const atisUpdate: AtisUpdate = await req.json();
    const {facility, atisType} = atisUpdate;

    // Fetch the flow preset for the given ICAO
    const flowPreset = await prisma.flowPreset.findFirst({
        where: {
            airport: {
                icao: facility,
            },
            presetName: {
                equals: atisUpdate.preset,
                mode: 'insensitive',
            },
        },
        include: {
            runways: true,
            airport: true,
        }
    });

    if (!flowPreset || flowPreset.airport.disableAutoAtis) {
        return NextResponse.json(false);
    }

    // Airports with split ATIS send departure and arrival separately, so one must not clear the other.
    const updatesDepartures = atisType !== "arrival";
    const updatesArrivals = atisType !== "departure";

    const airportRunways = await prisma.airportRunway.findMany({
        where: {
            airportId: flowPreset.airportId,
        },
        select: {
            id: true,
        },
    });

    // Runways that are not part of the preset are not in use. The pages replace their flow with this list, so it has every runway.
    const runways = await prisma.$transaction(airportRunways.map(({id}) => {
        const presetRunway = flowPreset.runways.find(({runwayId}) => runwayId === id);
        return prisma.airportRunway.update({
            where: {id},
            data: {
                ...(updatesDepartures && {inUseDepartureTypes: presetRunway?.departureTypes ?? []}),
                ...(updatesArrivals && {inUseApproachTypes: presetRunway?.approachTypes ?? []}),
            },
        });
    }));

    return NextResponse.json({
        facilityId: flowPreset.airport.facilityId,
        runways,
    });
}