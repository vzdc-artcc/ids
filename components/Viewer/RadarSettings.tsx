'use client';
import React, {useState} from 'react';
import {Radar} from "@/generated/prisma/client";
import {Autocomplete, Button, Card, CardContent, CircularProgress, Stack, TextField, Typography} from "@mui/material";
import {toast} from "react-toastify";
import {fetchAllRadars, updateNotams} from "@/actions/radar";
import {useServerQuery} from "@/hooks/useServerQuery";
import {joinLines, splitLines} from "@/lib/lines";
import {socket} from "@/lib/socket";

export default function RadarSettings() {

    const {data: radars, refresh} = useServerQuery('all-radars', fetchAllRadars);
    const [selectedId, setSelectedId] = useState<string>();
    const selectedRadar = radars?.find((radar) => radar.id === selectedId);

    if (!radars) {
        return <CircularProgress/>;
    }

    return (
        <Stack direction="column" spacing={2} sx={{mx: 2}}>
            <Card>
                <CardContent>
                    <Autocomplete
                        options={radars}
                        getOptionLabel={(option) => option.facilityId}
                        value={selectedRadar ?? null}
                        onChange={(event, newValue) => setSelectedId(newValue?.id)}
                        renderInput={(params) => <TextField {...params} label="Select Radar" variant="outlined"/>}
                    />
                    <Button variant="contained" size="small" sx={{mt: 2}} onClick={() => {
                        setSelectedId(undefined);
                        refresh();
                    }}>Refresh Radars</Button>
                    <Typography>Use this if radar information is not in sync with what is in the IDS.</Typography>
                </CardContent>
            </Card>
            {/* The key gives every radar its own form state. */}
            {selectedRadar && <RadarSettingsForm key={selectedRadar.id} radar={selectedRadar} onSaved={refresh}/>}
        </Stack>
    );
}

function RadarSettingsForm({radar, onSaved}: { radar: Radar, onSaved: () => void }) {

    const [notams, setNotams] = useState(joinLines(radar.notams));

    const saveNotams = async () => {
        const updated = await updateNotams(radar.id, splitLines(notams));

        toast.success('NOTAMs updated successfully');
        socket.emit(`${updated.facilityId}-notam`, updated.notams);
        onSaved();
    };

    return (
        <Card>
            <CardContent>
                <Typography variant="h6" gutterBottom>{radar.facilityId} Information</Typography>
                <TextField
                    label="NOTAMs"
                    placeholder="Separate each NOTAM with a new line"
                    variant="outlined"
                    value={notams}
                    onChange={(e) => setNotams(e.target.value)}
                    fullWidth
                    multiline
                    sx={{mb: 1}}
                />
                <Button variant="contained" onClick={saveNotams}>Save NOTAMs</Button>
            </CardContent>
        </Card>
    );
}
