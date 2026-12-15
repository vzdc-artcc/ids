'use client'
import React, {useRef, useState} from 'react';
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
import {useMessageOnChange} from "@/hooks/useMessageOnChange";
import {useNow} from "@/hooks/useNow";
import {useServerQuery} from "@/hooks/useServerQuery";
import {useSocketEvent} from "@/hooks/useSocketEvent";
import {
    compareByStatus,
    getReleaseTimeText,
    ReleaseRequestWithStatus,
    ReleaseStatus,
    shouldKeepReleaseRequest,
    withStatus
} from "@/lib/releaseRequest";
import type {NewMessage} from "@/lib/messageStore";
import {socket} from "@/lib/socket";
import {AIRCRAFT_STATES, QueuedReleaseRequest} from "@/types";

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

    // Any request can change the queue positions of ours.
    useSocketEvent('new-release-request', refresh);
    useSocketEvent('delete-release-request', refresh);
    useSocketEvent('refresh-release-status', refresh);
    useSocketEvent('refresh-release', refresh);

    const deletedByUser = useRef(new Set<string>());

    // Low priority, because this panel already shows the releases.
    useMessageOnChange(data && Object.fromEntries(data.map(({id, callsign, released, releaseTime, condition}) =>
        [id, {callsign, released, releaseTime, condition}])), (changes) => changes.flatMap<NewMessage>(({key, from, to}) => {
        if (from && to) {
            return {
                text: `${to.callsign} REL ${to.released ? getReleaseTimeText(to) : 'REMOVED'}`,
                priority: 'low',
                sound: 'release_time_update',
            };
        }
        // Nobody has to act on a request that is deleted after its release time.
        const isPast = !!from?.released && !!from.releaseTime && from.releaseTime.getTime() < Date.now();
        if (!from || isPast || deletedByUser.current.has(key)) return [];
        return {text: `${from.callsign} RELEASE DELETED`, priority: 'low'};
    }));

    const clickDeleteReleaseRequest = async (id: string) => {
        deletedByUser.current.add(id);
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
