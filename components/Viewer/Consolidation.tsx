'use client';
import React, {useState} from 'react';
import {
    createConsolidation,
    deleteConsolidation,
    fetchConsolidationFormData,
    updateConsolidation
} from "@/actions/radarConsolidation";
import {
    Autocomplete,
    Box,
    Button,
    Card,
    CardContent,
    Checkbox,
    CircularProgress,
    Divider,
    FormControlLabel,
    TextField,
    Typography
} from "@mui/material";
import {toast} from "react-toastify";
import {Delete, Edit} from "@mui/icons-material";
import {useServerQuery} from "@/hooks/useServerQuery";
import {useSocketEvent} from "@/hooks/useSocketEvent";
import {authClient} from "@/lib/authClient";
import type {PublicUser} from "@/lib/publicUser";
import {socket} from "@/lib/socket";
import type {Consolidation, DefaultRadarConsolidationWithSectors, RadarSectorWithRadar} from "@/types/consolidation";

const getSectorLabel = (sector: RadarSectorWithRadar) => `${sector.radar.facilityId} - ${sector.identifier}`;
const isSameId = (a: { id: string }, b: { id: string }) => a.id === b.id;
const getIds = (items: { id: string }[]) => items.map((item) => item.id);

export default function Consolidation({onlyMe, onCreateSuccess}: { onlyMe?: boolean, onCreateSuccess?: () => void }) {

    const session = authClient.useSession();
    const {data, refresh} = useServerQuery('consolidation-form', fetchConsolidationFormData);
    const {consolidations, sectors, defaultConsolidations, users} = data || {};

    // Undefined until the controller picks someone, null when they clear the field.
    const [pickedUser, setPickedUser] = useState<PublicUser | null>();
    const [primarySector, setPrimarySector] = useState<RadarSectorWithRadar | null>(null);
    const [secondarySectors, setSecondarySectors] = useState<RadarSectorWithRadar[]>([]);
    const [editMode, setEditMode] = useState<string | null>(null);
    const [consolidateAllSectors, setConsolidateAllSectors] = useState<boolean>(false);

    const sessionUser = users?.find((user) => user.id === session.data?.user.id) ?? null;
    const selectedUser = pickedUser === undefined ? sessionUser : pickedUser;
    const effectiveUser = selectedUser ?? sessionUser;
    const yourConsolidation = consolidations?.find((consolidation) => consolidation.user.id === effectiveUser?.id);

    useSocketEvent('radar-consolidation', refresh);

    const resetForm = () => {
        setPrimarySector(null);
        setSecondarySectors([]);
        setEditMode(null);
        setConsolidateAllSectors(false);
    };

    /** Runs a consolidation action. Returns whether it succeeded. */
    const save = async (action: Promise<{ error?: string }>, successMessage: string) => {
        const {error} = await action;
        if (error) {
            toast.error(error);
            return false;
        }
        toast.success(successMessage);
        resetForm();
        refresh();
        socket.emit('radar-consolidation');
        return true;
    };

    const create = async (primary: RadarSectorWithRadar, secondary: RadarSectorWithRadar[], claimAll: boolean) => {
        if (!selectedUser) {
            toast.error('Controller is required');
            return;
        }
        if (await save(createConsolidation(selectedUser.id, primary.id, getIds(secondary), claimAll), 'Consolidation created successfully')) {
            onCreateSuccess?.();
        }
    };

    const handleEditToggle = (consolidation?: Consolidation) => {
        setPrimarySector(consolidation?.primarySector ?? null);
        setSecondarySectors(consolidation?.secondarySectors ?? []);
        setEditMode(consolidation?.id ?? null);
    };

    const handleSave = async () => {

        if (yourConsolidation && editMode === null) {
            await save(
                updateConsolidation(yourConsolidation.id, yourConsolidation.primarySector.id, getIds([...yourConsolidation.secondarySectors, ...secondarySectors])),
                'Consolidation updated successfully',
            );
            return;
        }

        if (!primarySector) {
            toast.error('Primary sector is required');
            return;
        }
        if (secondarySectors.some((sector) => sector.id === primarySector.id)) {
            toast.error('Primary sector cannot be a secondary sector');
            return;
        }

        if (editMode) {
            await save(updateConsolidation(editMode, primarySector.id, getIds(secondarySectors)), 'Consolidation updated successfully');
        } else {
            await create(primarySector, secondarySectors, consolidateAllSectors);
        }
    };

    const handleDelete = async (id: string) => {
        await deleteConsolidation(id);
        toast.success('Consolidation deleted successfully');
        refresh();
        socket.emit('radar-consolidation');
    };

    const handleDefaultConsolidationSelect = (consolidation: DefaultRadarConsolidationWithSectors | null) => {
        if (consolidation) {
            setConsolidateAllSectors(consolidation.claimAllUnassignedSectors);
            setPrimarySector(consolidation.primarySector);
            setSecondarySectors(consolidation.secondarySectors);
        }
    };

    return (
        <Box sx={{mx: 2}}>
            {!data && <CircularProgress color="inherit"/>}
            { !onlyMe && <Card sx={{mb: 2}}>
                <CardContent>
                    <Typography variant="h6">Active Radar Consolidations</Typography>
                    <Button variant="contained" size="small"
                            onClick={refresh} sx={{mt: 1,}}>Refresh
                        Consolidations</Button>
                    <Typography variant="subtitle1" gutterBottom>Use this if consolidations have changed while this tab
                        was open.</Typography>
                    {consolidations?.map((consolidation) => (
                        <Box key={consolidation.id} sx={{mb: 2}}>
                            <Typography
                                variant="subtitle2">{consolidation.primarySector.identifier} - {consolidation.user.fullName}</Typography>
                            <Divider/>
                            {editMode === consolidation.id ? (
                                <>
                                    <Autocomplete
                                        options={sectors || []}
                                        isOptionEqualToValue={isSameId}
                                        getOptionLabel={getSectorLabel}
                                        value={primarySector}
                                        onChange={(event, newValue) => setPrimarySector(newValue)}
                                        renderInput={(params) => <TextField {...params} label="Select Primary Sector"
                                                                            variant="outlined"
                                                                            helperText="This is the sector you are logged into VATSIM as."/>}
                                        sx={{mb: 2}}
                                    />
                                    <Autocomplete
                                        multiple
                                        options={sectors || []}
                                        isOptionEqualToValue={isSameId}
                                        disableCloseOnSelect
                                        getOptionLabel={getSectorLabel}
                                        value={secondarySectors}
                                        onChange={(event, newValue) => setSecondarySectors(newValue)}
                                        renderInput={(params) => <TextField {...params} label="Select Secondary Sectors"
                                                                            variant="outlined"
                                                                            helperText="Leave blank if you are only assuming the FULLY DECONSOLIDATED version of the primary sector. (Ex. K -> K)."/>}
                                        sx={{mb: 2}}
                                    />
                                    <Button variant="contained" onClick={handleSave} sx={{mr: 2}}>
                                        Save
                                    </Button>
                                    <Button variant="contained" onClick={() => handleEditToggle()}>
                                        Cancel
                                    </Button>
                                </>
                            ) : (
                                <>
                                    {consolidation.secondarySectors.length === 0 &&
                                        <Typography variant="body2">FULLY DE-CONSOLIDATED</Typography>}
                                    {consolidation.secondarySectors.map((sector) => (
                                        <Typography key={sector.id} variant="body2">{sector.identifier}</Typography>
                                    ))}
                                    <Box sx={{mt: 1,}}>
                                        <Button variant="outlined" color="inherit" size="small" startIcon={<Edit/>}
                                                onClick={() => handleEditToggle(consolidation)}
                                                sx={{mr: 2}}>
                                            Edit
                                        </Button>
                                        <Button variant="outlined" color="inherit" size="small" startIcon={<Delete/>}
                                                onClick={() => handleDelete(consolidation.id)}>
                                            Delete/Offline
                                        </Button>
                                    </Box>

                                </>
                            )}
                        </Box>
                    ))}
                </CardContent>
            </Card> }
            {!editMode && sectors && <Card>
                <CardContent>
                    <Typography variant="h6" gutterBottom>New Radar Consolidation</Typography>
                    <Autocomplete
                        options={users || []}
                        isOptionEqualToValue={isSameId}
                        getOptionLabel={(option) => `${option.firstName} ${option.lastName} (${option.cid})`}
                        value={selectedUser}
                        onChange={(event, newValue) => setPickedUser(newValue)}
                        renderInput={(params) => <TextField {...params} label="Select Controller" variant="outlined"/>}
                        sx={{mb: 2}}
                    />
                    <Autocomplete
                        options={sectors || []}
                        isOptionEqualToValue={isSameId}
                        getOptionLabel={getSectorLabel}
                        disabled={!!yourConsolidation}
                        value={yourConsolidation?.primarySector || primarySector}
                        onChange={(event, newValue) => setPrimarySector(newValue)}
                        renderInput={(params) => <TextField {...params} label="Select Primary Sector" variant="outlined"
                                                            helperText="This is the sector you are logged into VATSIM as."/>}
                        sx={{mb: 2}}
                    />
                    <Autocomplete
                        multiple
                        options={sectors || []}
                        isOptionEqualToValue={isSameId}
                        disableCloseOnSelect
                        getOptionLabel={getSectorLabel}
                        value={secondarySectors}
                        onChange={(event, newValue) => setSecondarySectors(newValue)}
                        renderInput={(params) => <TextField {...params} label="Select Secondary Sectors"
                                                            variant="outlined"
                                                            helperText="Leave blank if you are only assuming the FULLY DECONSOLIDATED version of the primary sector. (Ex. K -> K).  Also, if you already have a consolidation, the new secondary sectors will be added to the ones you already have."/>}
                        sx={{mb: 2}}
                    />
                    <Autocomplete
                        options={defaultConsolidations || []}
                        getOptionLabel={(option) => option.name}
                        onChange={(event, newValue) => handleDefaultConsolidationSelect(newValue)}
                        renderInput={(params) => <TextField {...params} label="Select Default Consolidation"
                                                            variant="outlined"
                                                            helperText="Select a default consolidation to pre-fill the primary and secondary sectors."/>}
                        sx={{mb: 2}}
                    />
                    <FormControlLabel control={<Checkbox
                        checked={consolidateAllSectors}
                        onChange={(event, checked) => setConsolidateAllSectors(checked)}
                    />}
                                      label="Claim ALL unassigned sectors?  You only use this is you are working an enroute position."/>
                    <Divider sx={{my: 2,}}/>
                    {defaultConsolidations?.filter((c) => c.showButton).map((c) => (
                        <Button key={c.id} variant="contained" size="small" sx={{m: 1,}}
                                onClick={() => create(c.primarySector, c.secondarySectors, c.claimAllUnassignedSectors)}>
                            {c.name}
                        </Button>
                    ))}
                    <Divider sx={{my: 2,}}/>
                    <Button variant="contained" onClick={handleSave}>
                        Create
                    </Button>
                </CardContent>
            </Card>}
        </Box>
    );
}
