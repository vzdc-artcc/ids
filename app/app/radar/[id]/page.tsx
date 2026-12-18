import React from 'react';
import prisma from "@/lib/prisma";
import {notFound} from "next/navigation";
import {Grid, Paper} from "@mui/material";
import Viewer from "@/components/Viewer/Viewer";
import ButtonsTray from "@/components/Tray/ButtonsTray";
import TmuGridItem from "@/components/Tmu/TmuGridItem";
import AirportInformationSmall from "@/components/Airport/AirportInformationSmall";

import RadarChartSelector from "@/components/Radar/RadarChartSelector";
import {Metadata} from "next";
import MetarLookup from "@/components/Airport/MetarLookup";
import SuaRequestInformation from "@/components/SuaRequest/SuaRequestInformation";
import MessagesProvider from "@/components/Providers/MessagesProvider";
import ReleaseRequestInformation from "@/components/ReleaseRequest/ReleaseRequestInformation";
import {getSession} from "@/lib/session";
import ConflictMinimap from "@/components/ConflictProbing/ConflictMinimap";
import RadarPositions from "@/components/Radar/RadarPositions";
import CharlotteLandingDirection from "@/components/Custom/CharlotteLandingDirection";
import ScrollableAirportList from "@/components/Radar/ScrollableAirportList";
import {fetchSingleTmu} from "@/actions/tmu";
import {fetchReleaseRequestsFiltered} from "@/actions/release";
import {isOisEnabled} from "@/lib/ois";
import {getRadarAreas} from "@/lib/neighbors";

// Every airport needs a link, so those without an SOP have the page with all publications.
const NO_SOP_LINK = 'https://vzdc.org/publications/downloads';

export async function generateMetadata(props: { params: Promise<{ id: string }> }): Promise<Metadata> {
    const params = await props.params;
    const {id} = params;

    return {
        title: `${id} -- IDS`,
    }
}

export default async function Page(props: { params: Promise<{ id: string }> }) {
    const params = await props.params;

    const {id} = params;

    const radar = await prisma.radar.findUnique({
        where: {
            facilityId: id,
        },
        include: {
            connectedAirports: {
                include: {
                    runways: true,
                },
                orderBy: {
                    facility: {
                        order: 'asc',
                    },
                },
            },
        },
    });

    if (!radar) {
        notFound();
    }


    const session = await getSession();

    if (!session) {
        return null;
    }

    const [notices, areas, releaseRequests, airportsWithSop] = await Promise.all([
        fetchSingleTmu(id),
        radar.isEnrouteFacility ? [] : getRadarAreas(id),
        fetchReleaseRequestsFiltered(session.user.cid, id),
        prisma.airport.findMany({
            where: {sopLink: {notIn: ['', NO_SOP_LINK]}},
            select: {icao: true, facilityId: true},
        }),
    ]);

    const height = 250;
    const airportItemHeight = 35;
    const freeHeight = 40;

    return (
        <MessagesProvider key={id} facility={id} cid={session.user.cid}>
            <Grid container columns={12}>
                <Grid size={8} sx={{border: 1, height, position: 'relative'}}>
                    <ScrollableAirportList maxHeight={height - freeHeight}>
                        {radar.connectedAirports.map((airport) => (
                            <AirportInformationSmall key={airport.id} airport={airport} runways={airport.runways}
                                                     height={airportItemHeight}/>
                        ))}
                    </ScrollableAirportList>
                    <Paper sx={{position: 'absolute', width: '100%', bottom: 0, zIndex: 1}}>
                        <Grid container columns={10} sx={{height: freeHeight,}}>
                            <MetarLookup/>
                            {radar.isEnrouteFacility && <Grid size={5} sx={{border: 1,}}>
                                <CharlotteLandingDirection/>
                            </Grid>}
                        </Grid>
                    </Paper>
                </Grid>
                <TmuGridItem facilityId={id} initialNotices={notices} big/>
                <RadarChartSelector airports={radar.connectedAirports} sopFacilities={Object.fromEntries(
                    airportsWithSop.map(({icao, facilityId}) => [icao, facilityId]))}/>
                <Grid size={3} height={350} sx={{border: 1, overflowY: 'auto',}}>
                    {radar.isEnrouteFacility ? <ConflictMinimap/> : <RadarPositions areas={areas}/>}
                </Grid>
                <ReleaseRequestInformation facility={id} cid={session.user.cid} initialRequests={releaseRequests}
                                           autoReleases={isOisEnabled()}/>
                <SuaRequestInformation/>
                <ButtonsTray radar={radar}/>
                <Viewer/>
            </Grid>
        </MessagesProvider>
    );
}
