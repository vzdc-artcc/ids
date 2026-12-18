'use client';
import React, {useState} from 'react';
import {Box, Divider, Grid, Switch, Tab, Tabs, TextField, Tooltip, Typography} from "@mui/material";
import {fetchSuaRequests} from "@/actions/sua";
import {useTrainingMode} from "@/components/Providers/TrainingModeProvider";
import {useMessageOnChange} from "@/hooks/useMessageOnChange";
import {useServerQuery} from "@/hooks/useServerQuery";
import {useSocketEvent} from "@/hooks/useSocketEvent";
import {formatZuluDate} from "@/lib/date";
import {socket} from "@/lib/socket";

export default function SuaRequestInformation() {

    const trainingMode = useTrainingMode();
    const {data: suaRequests} = useServerQuery('sua', fetchSuaRequests, {interval: 30 * 1000, enabled: !trainingMode});
    const [activeSuas, setActiveSuas] = useState<string[]>([]);
    const [tab, setTab] = useState<'scratchpad' | 'sua'>('scratchpad');
    const [scratchpad, setScratchpad] = useState('');

    useSocketEvent('sua-activate', (id: string) => setActiveSuas((prev) => prev.includes(id) ? prev : [...prev, id]));
    useSocketEvent('sua-deactivate', (id: string) => setActiveSuas((prev) => prev.filter((suaId) => suaId !== id)));

    useMessageOnChange(suaRequests && Object.fromEntries(suaRequests.map(({id, missionNumber}) =>
        [id, {missionNumber, active: activeSuas.includes(id)}])), (changes) => changes
        .filter(({from, to}) => from && to && from.active !== to.active)
        .map(({to}) => ({text: `SUA #${to?.missionNumber} ${to?.active ? 'ACTIVE' : 'INACTIVE'}`, priority: 'medium'})));

    const toggleActiveSuaRequest = (id: string) => {
        if (activeSuas.includes(id)) {
            socket.emit("sua-deactivate", id);
            return;
        }
        socket.emit("sua-activate", id);
    }

    return (
        <Grid size={5} sx={{border: 1, height: 250, display: 'flex', flexDirection: 'column',}}>
            <Tabs value={tab} onChange={(_, value) => setTab(value)} variant="fullWidth" textColor="inherit"
                  indicatorColor="secondary" sx={{minHeight: 32, borderBottom: 1, borderColor: 'divider',}}>
                <Tab value="scratchpad" label="SCRATCHPAD" sx={{minHeight: 32, py: 0.5,}}/>
                <Tab value="sua" label={suaRequests?.length ? `SUA (${suaRequests.length})` : 'SUA'}
                     sx={{minHeight: 32, py: 0.5,}}/>
            </Tabs>
            {tab === 'scratchpad' && <Box sx={{flex: 1, p: 1, display: 'flex',}}>
                <TextField multiline fullWidth value={scratchpad} onChange={(e) => setScratchpad(e.target.value)}
                           placeholder="SCRATCHPAD (does not save)" color="secondary"
                           sx={{flex: 1, '& .MuiInputBase-root': {height: '100%', alignItems: 'flex-start', overflowY: 'auto',},}}/>
            </Box>}
            {tab === 'sua' && <Box sx={{flex: 1, overflowY: 'auto',}}>
                {trainingMode && <Typography color="gray">DISABLED FOR TRAINING</Typography>}
                <Grid container columns={2} spacing={1}>
                    {suaRequests && suaRequests.map((request) => (
                        <Grid size={{xs: 2, lg: 1}} key={request.id} sx={{p: 0.5, border: 1, borderColor: 'red',}}>
                            <Typography variant="h6" fontSize={16}
                                        color={activeSuas.includes(request.id) ? 'lightgreen' : 'gold'}>#{request.missionNumber} {activeSuas.includes(request.id) ? 'ACTIVE' : (new Date(request.start) > new Date() ? 'SCHEDULED' : 'INACTIVE')}</Typography>
                            <Tooltip title="Toggle Active">
                                <Switch
                                    checked={activeSuas.includes(request.id)}
                                    onChange={() => toggleActiveSuaRequest(request.id)}
                                    size="small"
                                    color="info"
                                />
                            </Tooltip>
                            <Typography variant="body1">
                                {formatZuluDate(request.start)} - {formatZuluDate(request.end)}
                            </Typography>
                            {request.airspace.map((a) => (
                                <Typography variant="body2" key={a.id}>
                                    BLK <b>{a.identifier}</b>: | FL{a.bottomAltitude} - FL{a.topAltitude} |
                                </Typography>
                            ))}
                            <Divider color="white" style={{marginTop: 1,}}/>
                            <Typography variant="body2">- {request.details}</Typography>
                            <Divider color="white" style={{marginBottom: 1,}}/>
                            <Typography variant="caption">POC: {request.user.cid} | {request.afiliation}</Typography>
                        </Grid>
                    ))}
                </Grid>
            </Box>}
        </Grid>
    );
}
