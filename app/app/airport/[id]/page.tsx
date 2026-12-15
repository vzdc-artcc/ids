import React from 'react';
import prisma from "@/lib/prisma";
import {notFound} from "next/navigation";
import {Grid} from "@mui/material";
import AirportAtis from "@/components/Airport/AirportAtis";
import AirportFlowGridItem from "@/components/Airport/AirportFlowGridItem";
import AirportLocalInformation from "@/components/Airport/AirportLocalInformation";
import TmuGridItem from "@/components/Tmu/TmuGridItem";
import AirportRadarInformation from "@/components/Airport/AirportRadarInformation";
import AirportCharts from "@/components/Airport/AirportCharts";
import ButtonsTray from "@/components/Tray/ButtonsTray";
import Viewer from "@/components/Viewer/Viewer";
import {Metadata} from "next";
import MessagesProvider from "@/components/Providers/MessagesProvider";
import ReleaseRequestInformation from "@/components/ReleaseRequest/ReleaseRequestInformation";
import {getSession} from "@/lib/session";
import {fetchSingleTmu} from "@/actions/tmu";
import {getAirportRelatedConsolidations} from "@/actions/airport-split";
import {fetchReleaseRequestsFiltered} from "@/actions/release";

export async function generateMetadata(
    {params}: { params: Promise<{ id: string }> },
): Promise<Metadata> {
    const {id} = await params;

    return {
        title: `${id} -- IDS`,
    }
}

export default async function Page({params}: { params: Promise<{ id: string }> }) {

    const { id } = await params;

    const airport = await prisma.airport.findUnique({
        where: {
            facilityId: id,
        },
        include: {
            runways: true,
            radars: true,
        }
    });

    if (!airport) {
        notFound();
    }

    const session = await getSession();

    if (!session) {
        return null;
    }

    const [notices, sectors, releaseRequests] = await Promise.all([
        fetchSingleTmu(id),
        getAirportRelatedConsolidations(airport.icao),
        fetchReleaseRequestsFiltered(session.user.cid, id),
    ]);

    return (
        <MessagesProvider key={id} facility={id} cid={session.user.cid}>
            <Grid container columns={12}>
                <AirportAtis icao={airport.icao} atisIntegrationDisabled={airport.disableAutoAtis}/>
                <AirportFlowGridItem airport={airport} runways={airport.runways}/>
                <AirportLocalInformation airport={airport}/>
                <ReleaseRequestInformation facility={id} cid={session.user.cid} initialRequests={releaseRequests}/>
                <TmuGridItem facilityId={id} initialNotices={notices}/>
                <AirportRadarInformation icao={airport.icao} radars={airport.radars} initialSectors={sectors}/>
                <Grid size={6} sx={{border: 1, height: 250, overflow: 'auto',}}>
                    <AirportCharts icao={airport.icao}/>
                </Grid>
                <ButtonsTray airport={airport}/>
                <Viewer/>
            </Grid>
        </MessagesProvider>
    );
}
