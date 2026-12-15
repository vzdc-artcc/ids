'use client';
import React, {useState} from 'react';
import {Airport, AirportRunway, FlowPreset, FlowPresetRunway} from "@/generated/prisma/client";
import {fetchAllAirports, updateFlow, updateLocalSplit, updateNotams, updateVatisFlag} from "@/actions/airport";
import {
    Autocomplete,
    Box,
    Button,
    Card,
    CardContent,
    Checkbox,
    CircularProgress,
    FormControlLabel,
    Stack,
    TextField,
    Typography
} from "@mui/material";
import {toast} from "react-toastify";
import {fetchFlowPresetsForAirport} from "@/actions/flowPreset";
import {useServerQuery} from "@/hooks/useServerQuery";
import {joinLines, splitLines} from "@/lib/lines";
import {socket} from "@/lib/socket";

type AirportWithRunways = Airport & {
    runways: AirportRunway[];
};

type FlowPresetWithRunways = FlowPreset & {
    runways: FlowPresetRunway[],
}

type RunwaySettings = Record<string, { inUseDepartureTypes: string[], inUseApproachTypes: string[] }>;

export default function AirportSettings() {

    const {data: airports, refresh} = useServerQuery('all-airports', fetchAllAirports);
    const [selectedId, setSelectedId] = useState<string>();
    const selectedAirport = airports?.find((airport) => airport.id === selectedId);

    if (!airports) {
        return <CircularProgress/>;
    }

    return (
        <Stack direction="column" spacing={2} sx={{mx: 2}}>
            <Card>
                <CardContent>
                    <Autocomplete
                        options={airports}
                        getOptionLabel={(option) => option.icao}
                        value={selectedAirport ?? null}
                        onChange={(event, newValue) => setSelectedId(newValue?.id)}
                        renderInput={(params) => <TextField {...params} label="Select Airport" variant="outlined"/>}
                    />
                    <Button variant="contained" size="small" sx={{mt: 2,}} onClick={() => {
                        setSelectedId(undefined);
                        refresh();
                    }}>Refresh Airports</Button>
                    <Typography>Use this if airport information is not in sync with what is in the IDS.</Typography>
                </CardContent>
            </Card>
            {/* The key gives every airport its own form state. */}
            {selectedAirport &&
                <AirportSettingsForm key={selectedAirport.id} airport={selectedAirport} onSaved={refresh}/>}
        </Stack>
    );
}

function AirportSettingsForm({airport, onSaved}: { airport: AirportWithRunways, onSaved: () => void }) {

    const {data: flowPresets = []} = useServerQuery(`flow-presets-${airport.id}`, () => fetchFlowPresetsForAirport(airport.id));
    const [selectedFlowPreset, setSelectedFlowPreset] = useState<FlowPresetWithRunways | null>(null);
    const [runwaySettings, setRunwaySettings] = useState<RunwaySettings>(() => Object.fromEntries(
        airport.runways.map(({id, inUseDepartureTypes, inUseApproachTypes}) => [id, {inUseDepartureTypes, inUseApproachTypes}])
    ));
    const [localSplit, setLocalSplit] = useState(joinLines(airport.localSplit));
    const [notams, setNotams] = useState(joinLines(airport.notams));

    const handleRunwayChange = (runwayId: string, type: 'inUseDepartureTypes' | 'inUseApproachTypes', values: string[]) => {
        setRunwaySettings((prev) => ({
            ...prev,
            [runwayId]: {
                ...prev[runwayId],
                [type]: values,
            },
        }));
    };

    const handleFlowPresetChange = (preset: FlowPresetWithRunways | null) => {
        setSelectedFlowPreset(preset);
        if (preset) {
            // Runways that are not part of the preset are not in use, so they have to be saved as well.
            setRunwaySettings(Object.fromEntries(airport.runways.map(({id}) => {
                const runway = preset.runways.find(({runwayId}) => runwayId === id);
                return [id, {
                    inUseDepartureTypes: runway?.departureTypes ?? [],
                    inUseApproachTypes: runway?.approachTypes ?? [],
                }];
            })));
        }
    };

    const saveFlow = async () => {
        const {runways, errors} = await updateFlow(airport.icao, runwaySettings);

        if (errors) {
            toast.error('There was an error updating the flow');
            return;
        }

        toast.success('Flow updated successfully');
        socket.emit(`${airport.facilityId}-flow`, runways);
        onSaved();
    };

    const saveLocalSplit = async () => {
        const {airport: updated} = await updateLocalSplit(airport.id, splitLines(localSplit));

        toast.success('Local Split updated successfully');
        socket.emit(`${updated.facilityId}-lcl-split`, updated.localSplit);
        onSaved();
    };

    const saveNotams = async () => {
        const {airport: updated} = await updateNotams(airport.id, splitLines(notams));

        toast.success('NOTAMs updated successfully');
        socket.emit(`${updated.facilityId}-notam`, updated.notams);
        onSaved();
    };

    const handleVatisChange = async (disabled: boolean) => {
        await updateVatisFlag(airport.icao, disabled);

        toast.success('Changed ATIS mode successfully');
        socket.emit(`${airport.icao}-vatis-integration`, !disabled);
        onSaved();
    };

    return (
        <>
            <Card>
                <CardContent>
                    <Typography variant="h6" gutterBottom>{airport.icao} Settings</Typography>
                    <Stack direction="column" spacing={2}>
                        <FormControlLabel
                            control={<Checkbox defaultChecked={airport.disableAutoAtis} name="disableAutoAtis"/>}
                            label="Disable vATIS Sync?"
                            onChange={(event, checked) => handleVatisChange(checked)}/>
                        <Autocomplete
                            options={flowPresets}
                            value={selectedFlowPreset}
                            getOptionLabel={(option) => option.presetName}
                            onChange={(event, newValue) => handleFlowPresetChange(newValue)}
                            renderInput={(params) => <TextField {...params}
                                                                label={'Select flow preset'}
                                                                variant="filled"/>}
                        />
                        {airport.runways.map((runway) => (
                            <Stack key={runway.id} direction="column" spacing={1}>
                                <Typography variant="subtitle2">Runway {runway.runwayIdentifier}</Typography>
                                <Autocomplete
                                    multiple
                                    options={runway.availableDepartureTypes}
                                    value={runwaySettings[runway.id]?.inUseDepartureTypes || []}
                                    onChange={(event, newValue) => handleRunwayChange(runway.id, 'inUseDepartureTypes', newValue)}
                                    renderInput={(params) => <TextField {...params}
                                                                        label={`Select RW${runway.runwayIdentifier} Departure Types`}
                                                                        variant="outlined"/>}
                                />
                                <Autocomplete
                                    multiple
                                    options={runway.availableApproachTypes}
                                    value={runwaySettings[runway.id]?.inUseApproachTypes || []}
                                    onChange={(event, newValue) => handleRunwayChange(runway.id, 'inUseApproachTypes', newValue)}
                                    renderInput={(params) => <TextField {...params}
                                                                        label={`Select RW${runway.runwayIdentifier} Approach Types`}
                                                                        variant="outlined"/>}
                                />
                            </Stack>
                        ))}
                        <Box>
                            <Button variant="contained" onClick={saveFlow}>Save Flow</Button>
                        </Box>
                    </Stack>
                </CardContent>
            </Card>
            <Card>
                <CardContent>
                    <Typography variant="h6" gutterBottom>{airport.icao} Information</Typography>
                    <TextField
                        label="Local Split"
                        placeholder="Separate each entry with a new line"
                        variant="outlined"
                        value={localSplit}
                        onChange={(e) => setLocalSplit(e.target.value)}
                        fullWidth
                        multiline
                        sx={{mb: 1,}}
                    />
                    <Button variant="contained" onClick={saveLocalSplit} sx={{mb: 2,}}>Save Local Split</Button>
                    <TextField
                        label="NOTAMs"
                        placeholder="Separate each NOTAM with a new line"
                        variant="outlined"
                        value={notams}
                        onChange={(e) => setNotams(e.target.value)}
                        fullWidth
                        multiline
                        sx={{mb: 1,}}
                    />
                    <Button variant="contained" onClick={saveNotams}>Save NOTAMs</Button>
                </CardContent>
            </Card>
        </>
    );
}
