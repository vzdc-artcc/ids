'use client';
import React, {useState} from 'react';
import {TmuNotice} from "@/generated/prisma/client";
import {Box, Grid, Tab, Tabs, TextField} from "@mui/material";
import {fetchSuaRequests} from "@/actions/sua";
import {useTrainingMode} from "@/components/Providers/TrainingModeProvider";
import SuaRequestInformation from "@/components/SuaRequest/SuaRequestInformation";
import TmuNotices from "@/components/Tmu/TmuNotices";
import {useLocalStorage} from "@/hooks/useLocalStorage";
import {useServerQuery} from "@/hooks/useServerQuery";

type RadarTab = 'tmu' | 'sua' | 'scratchpad';

const tabSx = {minHeight: 32, py: 0.5,};

/** The TMU notices, SUA requests and a scratchpad, in tabs. */
export default function RadarTabs({facilityId, initialNotices}: {
    facilityId: string,
    initialNotices: TmuNotice[],
}) {

    const trainingMode = useTrainingMode();
    const {data: suaRequests} = useServerQuery('sua', fetchSuaRequests, {interval: 30 * 1000, enabled: !trainingMode});
    const [selectedTab, setSelectedTab] = useState<RadarTab | null>(null);
    // Kept per facility in this browser, so it survives a reload.
    const [scratchpad, setScratchpad] = useLocalStorage(`scratchpad-${facilityId}`);

    // SUA requests come first until the user picks a tab.
    const tab = selectedTab ?? (suaRequests?.length ? 'sua' : 'tmu');

    // Every tab stays mounted, so the TMU and SUA messages still go out while another tab shows.
    const panelSx = (name: RadarTab) => ({flex: 1, minHeight: 0, overflowY: 'auto', display: tab === name ? 'block' : 'none',});

    return (
        <Grid size={5} sx={{border: 1, height: 250, display: 'flex', flexDirection: 'column',}}>
            <Tabs value={tab} onChange={(_, value: RadarTab) => setSelectedTab(value)} variant="fullWidth"
                  textColor="inherit" indicatorColor="secondary"
                  sx={{minHeight: 32, flexShrink: 0, borderBottom: 1, borderColor: 'divider',}}>
                <Tab value="tmu" label="TMU" sx={tabSx}/>
                <Tab value="sua" label={suaRequests?.length ? `SUA (${suaRequests.length})` : 'SUA'} sx={tabSx}/>
                <Tab value="scratchpad" label="SCRATCHPAD" sx={tabSx}/>
            </Tabs>
            <Box sx={{...panelSx('tmu'), p: 0.5,}}>
                <TmuNotices facilityId={facilityId} initialNotices={initialNotices}/>
            </Box>
            <Box sx={panelSx('sua')}>
                <SuaRequestInformation suaRequests={suaRequests} trainingMode={trainingMode}/>
            </Box>
            <Box sx={{...panelSx('scratchpad'), p: 1, overflowY: 'hidden', display: tab === 'scratchpad' ? 'flex' : 'none',}}>
                <TextField multiline fullWidth value={scratchpad} onChange={(e) => setScratchpad(e.target.value)}
                           placeholder="SCRATCHPAD (saved in this browser)" color="secondary"
                           sx={{flex: 1, '& .MuiInputBase-root': {height: '100%', alignItems: 'flex-start', overflowY: 'auto',},}}/>
            </Box>
        </Grid>
    );
}
