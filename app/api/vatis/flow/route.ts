import {NextRequest, NextResponse} from "next/server";
import {z} from "zod";
import prisma from "@/lib/prisma";
import {getVatisSignatureProblem, isVatisSignatureRequired} from "@/lib/vatisAuth";

const atisUpdateZ = z.object({
    facility: z.string(),
    preset: z.string(),
    atisType: z.string().nullish(),
});

export async function POST(req: NextRequest) {
    // The websocket server passes on the token that it got from vATIS.
    const problem = await getVatisSignatureProblem(req);
    if (problem && isVatisSignatureRequired()) {
        console.warn(`Refused an update that vATIS did not sign: ${problem}`);
        return NextResponse.json({error: 'unauthorized'}, {status: 401});
    }

    const result = atisUpdateZ.safeParse(await req.json().catch(() => null));
    if (!result.success) {
        return NextResponse.json({error: 'invalid update'}, {status: 400});
    }
    const {facility, preset, atisType} = result.data;

    if (!isVatisSignatureRequired()) {
        // To see whether all real updates pass before the signature is required.
        console.log(`vATIS update for ${JSON.stringify(facility.slice(0, 10))}: ${problem ? `not signed (${problem})` : 'signed'}`);
    }

    // Fetch the flow preset for the given ICAO
    const flowPreset = await prisma.flowPreset.findFirst({
        where: {
            airport: {
                icao: facility,
            },
            presetName: {
                equals: preset,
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
    // Sorted like in updateFlow, so that two updates at the same time can't end in a deadlock.
    const runwayIds = airportRunways.map(({id}) => id).sort();
    const runways = await prisma.$transaction(runwayIds.map((id) => {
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