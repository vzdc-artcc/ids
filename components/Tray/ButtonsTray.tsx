'use client';
import React from 'react';
import {Button, ButtonGroup, Divider, Grid, Stack, Typography} from "@mui/material";
import Link from "next/link";
import {Airport, Radar} from "@/generated/prisma/client";
import ViewerButton from "@/components/Viewer/ViewerButton";
import {useViewer, VIEWER_SLOTS} from "@/hooks/useViewer";

const PUBLICATIONS_URL = 'https://vzdc.org/publications/downloads?ids=true';

export default function ButtonsTray({airport, radar,}: { airport?: Airport, radar?: Radar, }) {

    const {activeSlot, hrefToSelect, hrefToLoad} = useViewer();
    const facility = airport?.facilityId || radar?.facilityId;

    return (
        <Grid size={2} sx={{border: 1, height: 250, overflowY: 'auto', p: 0.5,}}>
            <Stack direction="row" spacing={1} alignItems="center" justifyContent="center" sx={{mt: 0.5,}}>
                <Typography variant="caption" textAlign="center" fontSize={10}>V SEL: </Typography>
                <ButtonGroup size="small" variant="contained" disableElevation>
                    {VIEWER_SLOTS.map((slot) => (
                        <ViewerButton key={slot} href={hrefToSelect(slot)} size="small" sx={{p: 0,}}
                                      color={activeSlot === slot ? 'primary' : 'inherit'}>V{slot}</ViewerButton>
                    ))}
                </ButtonGroup>
            </Stack>

            <Divider color="white" sx={{my: 1,}}/>
            <ButtonGroup size="small" variant="contained" disableElevation
                         sx={{flexWrap: 'wrap', gap: 1, '& .MuiButton-root': {borderRadius: 0,},}}>
                <ViewerButton color="inherit" href={hrefToLoad({viewer: 'wx'})}>WX</ViewerButton>
                <ViewerButton color="inherit" sx={{backgroundColor: 'lightcyan', color: 'black',}}
                              href={hrefToLoad({viewer: 'rel', facility})}>REL</ViewerButton>
                {radar?.isEnrouteFacility && <>
                    <ViewerButton color="inherit" sx={{backgroundColor: 'darkviolet', color: 'white',}}
                                  href={hrefToLoad({viewer: 'conflict-probing'})}>CONF-P</ViewerButton>
                    <ViewerButton color="inherit" sx={{backgroundColor: 'darkviolet', color: 'white',}}
                                  href={hrefToLoad({viewer: 'restrictions'})}>RSTR</ViewerButton>
                </>}
                <ViewerButton color="success"
                              href={hrefToLoad({viewer: 'prd', startAirport: airport?.iata})}>PRD</ViewerButton>
                <ViewerButton color="success" href={hrefToLoad({viewer: 'cs'})}>C/S</ViewerButton>
                <ViewerButton color="success" href={hrefToLoad({viewer: 'acft'})}>ACFT</ViewerButton>
                <ViewerButton color="secondary" href={hrefToLoad({viewer: 'sop', facility})}>SOP</ViewerButton>
                <ViewerButton color="secondary"
                              href={hrefToLoad({viewer: 'url', url: PUBLICATIONS_URL, urlName: 'PUB'})}
                              onNavigate={() => hrefToLoad({
                                  viewer: 'url',
                                  url: `${PUBLICATIONS_URL}&cb=${Date.now()}`,
                                  urlName: 'PUB',
                              })}>PUB</ViewerButton>
                <ViewerButton color="secondary"
                              href={hrefToLoad({viewer: 'url', url: 'https://asx.vzdc.org', urlName: 'ASX'})}>ASX</ViewerButton>
                <ViewerButton color="info" href={hrefToLoad({viewer: 'set-airport'})}>ARP/SET</ViewerButton>
                <ViewerButton color="warning" href={hrefToLoad({viewer: 'position'})}>POS</ViewerButton>
                <ViewerButton color="error" href={hrefToLoad({viewer: 'emergency'})}>EMRG</ViewerButton>
                <ViewerButton color="primary" href={hrefToLoad({})}>CLR</ViewerButton>
                <Link href="/">
                    <Button color="primary">EXIT</Button>
                </Link>
                <ViewerButton variant="outlined" color="inherit"
                              href={hrefToLoad({viewer: 'url', url: 'https://vzdc.org/', urlName: 'VZDC'})}>VZDC
                    WEBSITE</ViewerButton>
            </ButtonGroup>
            <Typography sx={{mt: 1,}}>&copy; {(new Date()).getFullYear()} vZDC</Typography>
            <Typography variant="subtitle2" color="red">NOT FOR REAL WORLD USE</Typography>
        </Grid>
    );
}
