'use client';
import React, {useState} from 'react';
import Form from "next/form";
import {Box, Button, FormControl, Grid, InputLabel, MenuItem, Select, TextField, Typography} from "@mui/material";
import {createReleaseRequest} from "@/actions/release";
import ReleasePeekField from "@/components/ReleaseRequest/ReleasePeekField";
import {toast} from "react-toastify";
import {socket} from "@/lib/socket";
import {useFormStatus} from "react-dom";
import {getReleaseTimeText} from "@/lib/releaseRequest";
import {AIRCRAFT_STATES, AIRCRAFT_TYPES} from "@/types";

export default function ReleaseWindow({ facilityId }: { facilityId: string }) {

    const [initState, setInitState] = useState("PUSH");
    const [aircraftType, setAircraftType] = useState('J');
    // A new key empties the peek after a request, so it can't show a stale answer.
    const [peekKey, setPeekKey] = useState(0);

    const handleSubmit = async (formData: FormData) => {
        // An error in a form action would replace the whole page.
        const result = await createReleaseRequest(formData.get('origin') as string || facilityId, formData).catch((error) => {
            console.error('Error requesting the release:', error);
            return null;
        });
        if (!result) {
            toast.error('The release may not have been requested. Check the list and try again.');
            return;
        }

        const { request, errors } = result;
        if (errors) {
            toast.error(errors.map(e => e.message).join('\n'));
            return;
        }

        socket.emit('new-release-request', request.id);
        // Most requests get their time at once.
        toast.success(request.released
            ? `${request.callsign} REL ${getReleaseTimeText(request)}`
            : `${request.callsign} FROM ${request.origin} -> ${request.destination}, AWAITING TMU`);
        setInitState("PUSH");
        setAircraftType('J');
        setPeekKey((key) => key + 1);
    }

    return (
        <Box sx={{ mx: 2, }}>
            <Typography variant="h5" gutterBottom textAlign="center" fontWeight="bold">Departure Release Request</Typography>
            <Typography textAlign="center" sx={{ mb: 2, }}>Use <b>only</b> during periods of high traffic volume or if instructed to do so by event staff or overlying ATC.</Typography>
            <Box sx={{mb: 2,}}><ReleasePeekField key={peekKey} facility={facilityId}/></Box>
            <Form action={handleSubmit}>
                <Grid container columns={6} spacing={1}>
                    <Grid size={2}>
                        <TextField
                            variant="filled"
                            label="RELEASE"
                            placeholder="Callsign"
                            name="callsign"
                            required
                            fullWidth
                        />
                    </Grid>
                    <Grid size={2}>
                        <TextField
                            variant="filled"
                            label="TO (optional)"
                            placeholder="Destination"
                            helperText="Blank: the filed destination."
                            name="destination"
                            fullWidth
                        />
                    </Grid>
                    <Grid size={2}>
                        <TextField
                            variant="filled"
                            label="FROM"
                            placeholder="Origin"
                            name="origin"
                            defaultValue={facilityId}
                            required
                            fullWidth
                        />
                    </Grid>

                    <Grid size={2}>
                        <FormControl variant="filled" fullWidth>
                            <InputLabel id="status-label">Status</InputLabel>
                            <Select
                                labelId="status-label"
                                name="initState"
                                value={initState}
                                onChange={e => setInitState(e.target.value)}
                                required
                            >
                                {AIRCRAFT_STATES.map((state) => (
                                    <MenuItem key={state} value={state}>{state}</MenuItem>
                                ))}
                            </Select>
                        </FormControl>
                    </Grid>
                    <Grid size={2}>
                        <FormControl variant="filled" fullWidth>
                            <InputLabel id="aircraft-type-label">A/C Type</InputLabel>
                            <Select
                                labelId="aircraft-type-label"
                                name="aircraftType"
                                value={aircraftType}
                                onChange={e => setAircraftType(e.target.value)}
                                required
                            >
                                {Object.entries(AIRCRAFT_TYPES).map(([type, name]) => (
                                    <MenuItem key={type} value={type}>{name}</MenuItem>
                                ))}
                            </Select>
                        </FormControl>
                    </Grid>
                    <Grid size={2}>
                        <TextField
                            variant="filled"
                            label="Free Text or NON-STANDARD departure runway (optional)"
                            helperText="Use only if there will be an impact to release time."
                            name="freeText"
                            fullWidth
                        />
                    </Grid>
                    <Grid size={6}>
                        <SubmitButton/>
                        <Typography variant="subtitle2" gutterBottom>**Text will be auto-capitalized upon submission.</Typography>
                    </Grid>
                </Grid>
            </Form>
        </Box>

    );
}

/** Getting the time can take a few seconds. */
function SubmitButton() {

    const {pending} = useFormStatus();

    return (
        <Button type="submit" size="large" variant="contained" loading={pending} sx={{ width: '100%', }}>
            Submit
        </Button>
    );
}
