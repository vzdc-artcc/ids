import React from 'react';
import prisma from "@/lib/prisma";
import {notFound} from "next/navigation";
import {Grid, Typography} from "@mui/material";
import AirportAtis from "@/components/Airport/AirportAtis";
import AirportFlowGridItem from "@/components/Airport/AirportFlowGridItem";
import AirportLocalInformation from "@/components/Airport/AirportLocalInformation";
import TmuGridItem from "@/components/Tmu/TmuGridItem";
import TmuNotices from "@/components/Tmu/TmuNotices";
import RadarPositions from "@/components/Radar/RadarPositions";
import AirportChartSelector from "@/components/Airport/AirportChartSelector";
import ButtonsTray from "@/components/Tray/ButtonsTray";
import Viewer from "@/components/Viewer/Viewer";
import {Metadata} from "next";
import MessagesProvider from "@/components/Providers/MessagesProvider";
import ReleaseRequestInformation from "@/components/ReleaseRequest/ReleaseRequestInformation";
import {getSession} from "@/lib/session";
import {fetchSingleTmu} from "@/actions/tmu";
import {fetchReleaseRequestsFiltered} from "@/actions/release";
import {isOisEnabled} from "@/lib/ois";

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
            radars: {
                select: {
                    facilityId: true,
                    sectors: {select: {identifier: true, frequency: true}},
                },
                orderBy: [{isEnrouteFacility: 'asc'}, {facilityId: 'asc'}],
            },
        }
    });

    if (!airport) {
        notFound();
    }

    const session = await getSession();

    if (!session) {
        return null;
    }

    const [notices, releaseRequests, airports] = await Promise.all([
        fetchSingleTmu(id),
        fetchReleaseRequestsFiltered(session.user.cid, id),
        prisma.airport.findMany({select: {icao: true}, orderBy: {facility: {order: 'asc'}}}),
    ]);

    return (
        <MessagesProvider key={id} facility={id} cid={session.user.cid}>
            <Grid container columns={12}>
                <AirportAtis icao={airport.icao} atisIntegrationDisabled={airport.disableAutoAtis}/>
                <AirportFlowGridItem airport={airport} runways={airport.runways}/>
                <AirportLocalInformation airport={airport}/>
                <ReleaseRequestInformation facility={id} cid={session.user.cid} initialRequests={releaseRequests}
                                           autoReleases={isOisEnabled()}/>
                <TmuGridItem>
                    <TmuNotices facilityId={id} initialNotices={notices}/>
                </TmuGridItem>
                <Grid size={3} sx={{border: 1, height: 250, overflowY: 'auto',}}>
                    <Typography variant="h6">RADAR ONLINE</Typography>
                    <RadarPositions areas={airport.radars.map(({facilityId, sectors}) => ({id: facilityId, sectors}))}/>
                </Grid>
                <AirportChartSelector currentIcao={airport.icao} icaos={airports.map(({icao}) => icao)}/>
                <ButtonsTray airport={airport}/>
                <Viewer/>
            </Grid>
        </MessagesProvider>
    );
}
