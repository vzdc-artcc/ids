'use client';
import React, {Activity} from 'react';
import {Box, ButtonGroup, Divider, Grid, Stack, Typography} from "@mui/material";
import UrlViewer from "@/components/Viewer/UrlViewer";
import EmergencyChecklist from "@/components/Viewer/EmergencyChecklist";
import PositionChecklist from "@/components/Viewer/PositionChecklist";
import Weather from "@/components/Viewer/Weather";
import SopViewer from "@/components/Viewer/SopViewer";
import PreferredRoutes from "@/components/Viewer/PreferredRoutes";
import Airspace from "@/components/Viewer/Airspace";
import AirportSettings from "@/components/Viewer/AirportSettings";
import RadarSettings from "@/components/Viewer/RadarSettings";
import Consolidation from "@/components/Viewer/Consolidation";
import ReleaseWindow from "@/components/Viewer/ReleaseWindow";
import ConflictProbingInformation from "@/components/ConflictProbing/ConflictProbingInformation";
import AircraftLookup from "@/components/Viewer/AircraftLookup";
import SeparationHelper from "@/components/Viewer/SeparationHelper";
import CallsignLookup from "@/components/Viewer/CallsignLookup";
import ViewerButton from "@/components/Viewer/ViewerButton";
import {SlotParams, useViewer, VIEWER_SLOTS} from "@/hooks/useViewer";

const DISPLAY_LABELS: Record<string, string> = {
    url: 'URL',
    emergency: 'EMRG',
    position: 'POS',
    'conflict-probing': 'CONF-P',
    wx: 'WX',
    sop: 'SOP',
    prd: 'PRD',
    cs: 'C/S',
    acft: 'ACFT',
    airspace: 'ARPSC',
    'set-airport': 'ARP/SET',
    'set-radar': 'RDR/SET',
    consol: 'CONSOL',
    rel: 'REL',
};

const getLabel = (slot: string, {viewer, facility, startAirport, urlName}: SlotParams) => {
    if (!viewer) return `V${slot}`;

    const name = viewer === 'url' ? (urlName || 'URL') : (DISPLAY_LABELS[viewer] || viewer.toUpperCase());
    const subtitle = viewer === 'sop' || viewer === 'rel' ? facility : viewer === 'prd' ? startAirport : undefined;

    return `V${slot} · ${name}${subtitle ? ` / ${subtitle}` : ''}`;
}

export default function Viewer() {

    const {activeSlot, getSlot, hrefToSelect} = useViewer();

    return (
        <Grid size={12} sx={{mb: 4, overflow: 'auto', border: 1,}}>
            <Stack direction="row" spacing={0.5} alignItems="center" sx={{mb: 0.5,}}>
                <ButtonGroup size="small" variant="contained" disableElevation>
                    {VIEWER_SLOTS.map((slot) => (
                        <ViewerButton key={slot} href={hrefToSelect(slot)}
                                      color={activeSlot === slot ? 'success' : 'inherit'}
                                      sx={{px: 1.5, minWidth: 80, fontSize: 11,}}>
                            {getLabel(slot, getSlot(slot))}
                        </ViewerButton>
                    ))}
                </ButtonGroup>
            </Stack>

            <Divider color="cyan" sx={{mb: 1,}} id="viewer"/>

            <Box sx={{height: '75vh', overflow: 'auto', border: 1,}}>
                {VIEWER_SLOTS.map((slot) => {
                    const params = getSlot(slot);

                    if (!params.viewer) {
                        return slot === activeSlot && (
                            <Typography key={slot} variant="body2" color="text.secondary"
                                        sx={{p: 2, textAlign: 'center',}}>
                                No content loaded. Use the buttons panel to load content into V{slot}.
                            </Typography>
                        );
                    }

                    // Activity keeps the state of hidden viewers (e.g. checklists) but stops their polling.
                    return (
                        <Activity key={slot} mode={slot === activeSlot ? 'visible' : 'hidden'}>
                            <Box sx={{height: '100%',}}>
                                <ViewerContent {...params}/>
                            </Box>
                        </Activity>
                    );
                })}
            </Box>
        </Grid>
    );
}

function ViewerContent({viewer, facility, url, startAirport}: SlotParams) {
    switch (viewer) {
        case 'url':
            return <UrlViewer url={url || ''}/>;
        case 'emergency':
            return <EmergencyChecklist/>;
        case 'position':
            return <PositionChecklist/>;
        case 'conflict-probing':
            return <ConflictProbingInformation/>;
        case 'wx':
            return <Weather/>;
        case 'sop':
            return <SopViewer facility={facility}/>;
        case 'prd':
            return <PreferredRoutes startAirport={startAirport}/>;
        case 'cs':
            return <CallsignLookup/>;
        case 'acft':
            return (
                <Grid container spacing={2} sx={{mx: 1,}}>
                    <Grid size={{xs: 12, lg: 7,}}><AircraftLookup/></Grid>
                    {/* Stays in view while the list of aircraft scrolls. */}
                    <Grid size={{xs: 12, lg: 5,}} sx={{position: 'sticky', top: 0, alignSelf: 'flex-start',}}>
                        <SeparationHelper/>
                    </Grid>
                </Grid>
            );
        case 'airspace':
            return <Airspace/>;
        case 'set-airport':
            return <AirportSettings/>;
        case 'set-radar':
            return <RadarSettings/>;
        case 'consol':
            return <Consolidation/>;
        case 'rel':
            return <ReleaseWindow facilityId={facility || ''}/>;
        default:
            return null;
    }
}
