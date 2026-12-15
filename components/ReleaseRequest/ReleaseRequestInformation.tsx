'use client'
import React, {useState} from 'react';
import {
    Button,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    FormControl,
    Grid,
    IconButton,
    InputLabel,
    MenuItem,
    Select,
    TextField,
    Tooltip,
    Typography
} from "@mui/material";
import {RemoveCircleOutline} from "@mui/icons-material";
import Form from "next/form";
import {toast} from "react-toastify";
import {deleteReleaseRequest, fetchReleaseRequestsFiltered, notifyNewReleaseStatus} from "@/actions/release";
import FormSaveButton from "@/components/Admin/Form/FormSaveButton";
import {useNow} from "@/hooks/useNow";
import {useServerQuery} from "@/hooks/useServerQuery";
import {useSocketEvent} from "@/hooks/useSocketEvent";
import {formatZuluDate} from "@/lib/date";
import {
    compareByStatus,
    ReleaseRequestWithStatus,
    ReleaseStatus,
    shouldKeepReleaseRequest,
    withStatus
} from "@/lib/releaseRequest";
import {socket} from "@/lib/socket";
import {playSound} from "@/lib/sound";
import {AIRCRAFT_STATES, QueuedReleaseRequest, ReleaseRequestWithUser} from "@/types";

export default function ReleaseRequestInformation({facility, cid, initialRequests}: {
    facility: string,
    cid: string,
    initialRequests: QueuedReleaseRequest[],
}) {

    const now = useNow(5000);
    const {data, refresh} = useServerQuery(`releases-${facility}-${cid}`, () => fetchReleaseRequestsFiltered(cid, facility), {
        initialData: initialRequests,
    });
    const [updateReleaseRequest, setUpdateReleaseRequest] = useState<ReleaseRequestWithStatus>();

    const releaseRequests = now === null ? [] : (data || [])
        .filter((rr) => shouldKeepReleaseRequest(rr, now))
        .map((rr) => withStatus(rr, now))
        .sort(compareByStatus);

    const isRelevant = (rr: ReleaseRequestWithUser) => rr.startedBy.cid === cid || rr.initFacility === facility;

    // Any request can change the queue positions of ours.
    useSocketEvent('new-release-request', refresh);
    useSocketEvent('delete-release-request', refresh);
    useSocketEvent('refresh-release-status', refresh);
    useSocketEvent('refresh-release', (rr: ReleaseRequestWithUser) => {
        refresh();
        if (!isRelevant(rr)) return;

        toast.info(`Release time for ${rr.callsign} updated to ${rr.released ? (rr.releaseTime ? formatZuluDate(rr.releaseTime, true) : 'ANY') : 'NONE'}. `, {
            autoClose: 60 * 1000,
            closeOnClick: true,
            theme: "colored",
        });
        playSound('release_time_update');
    });

    const clickDeleteReleaseRequest = async (id: string) => {
        if (await deleteReleaseRequest(id)) {
            socket.emit('delete-release-request', id);
        }
    }

    const submitNewStatus = async (formData: FormData) => {
        if (!updateReleaseRequest) return;

        const updated = await notifyNewReleaseStatus(updateReleaseRequest.id, formData.get('status') as string, formData.get('freeText') as string);
        socket.emit('refresh-release-status', updated);
        setUpdateReleaseRequest(undefined);
        toast.success("New status notified.");
    }

    return (
        <>
            <Grid size={5} sx={{border: 1, height: 250, overflowY: 'auto',}}>
                <Typography variant="h6">RELEASE</Typography>
                {releaseRequests.map((releaseRequest) => (
                        <Typography key={releaseRequest.id}
                                    style={{ cursor: 'pointer', }}
                                    color={getColor(releaseRequest.status)} sx={{ backgroundColor: releaseRequest.status === "ACTIVE" ? 'limegreen' : 'inherit'}}>
                            <Tooltip title="Delete release request">
                                <IconButton size="small" sx={{ p: 0, m: 0, mx: 1, }} onClick={() => clickDeleteReleaseRequest(releaseRequest.id)}>
                                    <RemoveCircleOutline fontSize="small" />
                                </IconButton>
                            </Tooltip>
                            <span onClick={() => setUpdateReleaseRequest(releaseRequest)}><b>{releaseRequest.callsign}</b> | <i style={{ color: releaseRequest.freeText ? 'red' : 'inherit', }}>{releaseRequest.initState}&nbsp;</i> {!releaseRequest.released && releaseRequest.queuePosition >= 0 && `(${releaseRequest.destination}-${releaseRequest.queuePosition + 1})`} | {getReleaseTimeText(releaseRequest)}{releaseRequest.initFacility !== facility ? ` | ${releaseRequest.initFacility}` : ''}</span>
                        </Typography>
                    ))}
            </Grid>
            <Dialog open={!!updateReleaseRequest} onClose={() => setUpdateReleaseRequest(undefined)} maxWidth="sm" fullWidth>
                {updateReleaseRequest &&
                    <>
                        <DialogTitle>NEW STATUS - {updateReleaseRequest.callsign}</DialogTitle>
                        <Form action={submitNewStatus}>
                            <DialogContent>
                                <FormControl variant="filled" fullWidth>
                                    <InputLabel id="status-label">Status</InputLabel>
                                    <Select
                                        labelId="status-label"
                                        name="status"
                                        defaultValue={updateReleaseRequest.initState}
                                        required
                                    >
                                        {AIRCRAFT_STATES.map((state) => (
                                            <MenuItem key={state} value={state}>{state}</MenuItem>
                                        ))}
                                    </Select>
                                </FormControl>
                                <TextField
                                    variant="filled"
                                    label="Free Text or NON-STANDARD departure runway (optional)"
                                    helperText="Use only if there will be an impact to release time."
                                    name="freeText"
                                    defaultValue={updateReleaseRequest.freeText || ''}
                                    fullWidth
                                    sx={{ mt: 2, }}
                                    />
                                <DialogActions>
                                    <Button color="inherit" size="small" onClick={() => setUpdateReleaseRequest(undefined)}>Cancel</Button>
                                    <FormSaveButton size="small" label="Update"/>
                                </DialogActions>
                            </DialogContent>
                        </Form>
                    </> }
            </Dialog>
        </>

    );
}

const getColor = (status: ReleaseStatus) => {
    switch (status) {
        case 'PENDING':
            return 'silver';
        case 'SOON':
            return 'gold';
        case 'ACTIVE':
            return 'white';
        case 'EXPIRED':
            return 'red';
    }
}

const getReleaseTimeText = (rr: ReleaseRequestWithStatus): string => {
    if (!rr.released) {
        return '-/-';
    }

    switch (rr.condition) {
        case 'window':
            if (!rr.releaseTime) {
                return 'ANY';
            } else if (rr.releaseTime && rr.lowerDate && rr.upperDate) {
                return `${formatZuluDate(rr.lowerDate, true)} - ${formatZuluDate(rr.upperDate, true).substring(2)}`;
            }
            return 'ERR';
        case 'before':
            if (rr.releaseTime) {
                return `AIRBORNE BEFORE ${formatZuluDate(rr.releaseTime, true)}`;
            }
            return 'ERR';
        case 'after':
            if (rr.releaseTime) {
                return `AIRBORNE AFTER ${formatZuluDate(rr.releaseTime, true)}`;
            }
            return 'ERR';
        default:
            return 'ERR';
    }
}
