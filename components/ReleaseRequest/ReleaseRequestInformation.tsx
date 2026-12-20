'use client'
import React, {useRef, useState} from 'react';
import {
    Box,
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
import {useFormStatus} from "react-dom";
import {toast} from "react-toastify";
import {
    deleteReleaseRequest,
    fetchReleaseRequestsFiltered,
    notifyNewReleaseStatus,
    requestNewReleaseTime
} from "@/actions/release";
import FormSaveButton from "@/components/Admin/Form/FormSaveButton";
import ReleasePeekField from "@/components/ReleaseRequest/ReleasePeekField";
import {useMessageOnChange} from "@/hooks/useMessageOnChange";
import {useNow} from "@/hooks/useNow";
import {useServerQuery} from "@/hooks/useServerQuery";
import {useSocketEvent} from "@/hooks/useSocketEvent";
import {
    compareByStatus,
    getFiledArrivalMismatch,
    getOis,
    getReleaseSource,
    getReleaseTimeText,
    RELEASE_SOURCE_TAGS,
    ReleaseRequestWithStatus,
    ReleaseStatus,
    shouldKeepReleaseRequest,
    withStatus
} from "@/lib/releaseRequest";
import type {NewMessage} from "@/lib/messageStore";
import {socket} from "@/lib/socket";
import {AIRCRAFT_STATES, QueuedReleaseRequest} from "@/types";

export default function ReleaseRequestInformation({facility, cid, initialRequests, autoReleases}: {
    facility: string,
    cid: string,
    initialRequests: QueuedReleaseRequest[],
    /** Whether times come from OIS, so that a controller can ask for a new one. */
    autoReleases: boolean,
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
    useMessageOnChange(data && Object.fromEntries(data.map((rr) => {
        const {id, callsign, released, releaseTime, condition} = rr;
        return [id, {callsign, released, releaseTime, condition, auto: !!getOis(rr)?.auto}];
    })), (changes) => changes.flatMap<NewMessage>(({key, from, to}) => {
        if (from && to) {
            return {
                text: `${to.callsign} REL ${to.released ? getReleaseTimeText(to) : 'REMOVED'}`,
                // No sound: the message is enough. TMU messages keep theirs.
                priority: 'low',
            };
        }
        // Nobody has to act on a request that is deleted after its release time.
        const isPast = !!from?.released && !!from.releaseTime && from.releaseTime.getTime() < Date.now();
        // An automatic ANY goes away by itself once the aircraft departed.
        const isDeparted = !!from?.released && !from.releaseTime && from.auto;
        if (!from || isPast || isDeparted || deletedByUser.current.has(key)) return [];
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

        try {
            const updated = await notifyNewReleaseStatus(updateReleaseRequest.id, formData.get('status') as string, formData.get('freeText') as string);
            socket.emit('refresh-release-status', updated);
            setUpdateReleaseRequest(undefined);
            toast.success("New status notified.");
        } catch (error) {
            // An error in a form action would replace the whole page.
            console.error('Error saving the status:', error);
            toast.error('The status was not saved. The request may have been deleted.');
            refresh();
        }
    }

    const submitNewTime = async (formData: FormData) => {
        if (!updateReleaseRequest) return;

        const result = await requestNewReleaseTime(updateReleaseRequest.id, formData.get('status') as string,
            formData.get('freeText') as string, formData.get('readyAt') as string || '').catch((error) => {
            console.error('Error requesting a new time:', error);
            return {error: 'NO ANSWER. CHECK THE RELEASE TIME IN THE LIST.'};
        });
        // Not only for the others: without a connection, this page would not hear of it either.
        refresh();
        // The status changed either way.
        socket.emit('refresh-release');
        if ('error' in result) {
            toast.error(result.error);
            return;
        }
        setUpdateReleaseRequest(undefined);
        toast.success(`${result.request.callsign} REL ${getReleaseTimeText(result.request)}`);
        if (result.warning) toast.warning(result.warning);
    }

    // A time the TMU typed stays the TMU's.
    const canGetNewTime = autoReleases && !!updateReleaseRequest &&
        (!updateReleaseRequest.released || !!getOis(updateReleaseRequest)?.auto);
    const filed = updateReleaseRequest && getOis(updateReleaseRequest);

    return (
        <>
            <Grid size={5} sx={{border: 1, height: 250, display: 'flex', flexDirection: 'column',}}>
                <Typography variant="h6">RELEASE</Typography>
                <Box sx={{flex: 1, minHeight: 0, overflowY: 'auto',}}>
                    {releaseRequests.map((releaseRequest) => (
                            <Typography key={releaseRequest.id}
                                        style={{ cursor: 'pointer', }}
                                        color={getColor(releaseRequest.status)} sx={{ backgroundColor: releaseRequest.status === "ACTIVE" ? 'limegreen' : 'inherit'}}>
                                <Tooltip title="Delete release request">
                                    <IconButton size="small" sx={{ p: 0, m: 0, mx: 1, }} onClick={() => clickDeleteReleaseRequest(releaseRequest.id)}>
                                        <RemoveCircleOutline fontSize="small" />
                                    </IconButton>
                                </Tooltip>
                                <span onClick={() => setUpdateReleaseRequest(releaseRequest)}><b>{releaseRequest.callsign}</b><FiledArrivalMismatch request={releaseRequest}/> | <i style={{ color: releaseRequest.freeText ? 'red' : 'inherit', }}>{releaseRequest.initState}&nbsp;</i> {!releaseRequest.released && releaseRequest.queuePosition >= 0 && `(${releaseRequest.destination}-${releaseRequest.queuePosition + 1})`} | {getReleaseTimeText(releaseRequest)}<ReleaseSourceTag request={releaseRequest}/>{releaseRequest.initFacility !== facility ? ` | ${releaseRequest.initFacility}` : ''}</span>
                            </Typography>
                        ))}
                </Box>
                <Box sx={{flexShrink: 0, borderTop: 1,}}>
                    <ReleasePeekField facility={facility} compact/>
                </Box>
            </Grid>
            <Dialog open={!!updateReleaseRequest} onClose={() => setUpdateReleaseRequest(undefined)} maxWidth="sm" fullWidth>
                {updateReleaseRequest &&
                    <>
                        <DialogTitle>NEW STATUS - {updateReleaseRequest.callsign}</DialogTitle>
                        <Form action={submitNewStatus}>
                            <DialogContent>
                                {filed && <Typography gutterBottom>
                                    FILED: {filed.departure} → {filed.arrival} {filed.aircraftType}
                                </Typography>}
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
                                {canGetNewTime && <TextField
                                    variant="filled"
                                    label="READY AT (optional)"
                                    helperText="For NEW TIME: when the aircraft will be ready, as 2330 or +10. Empty: from its status."
                                    name="readyAt"
                                    fullWidth
                                    autoComplete="off"
                                    slotProps={{htmlInput: {style: {textTransform: 'uppercase'}}}}
                                    sx={{ mt: 2, }}
                                    />}
                                <DialogActions>
                                    <Button color="inherit" size="small" onClick={() => setUpdateReleaseRequest(undefined)}>Cancel</Button>
                                    {canGetNewTime && <NewTimeButton action={submitNewTime}/>}
                                    <FormSaveButton size="small" label="Update"/>
                                </DialogActions>
                            </DialogContent>
                        </Form>
                    </> }
            </Dialog>
        </>

    );
}

/** The filed destination, when the controller typed another one. */
function FiledArrivalMismatch({request}: { request: ReleaseRequestWithStatus }) {
    const filedArrival = getFiledArrivalMismatch(request);
    return filedArrival ? <span style={{color: 'red',}}> {request.destination}≠{filedArrival}</span> : null;
}

/** Who made the time: OIS by itself, a person in OIS, or the TMU in IDS. */
function ReleaseSourceTag({request}: { request: ReleaseRequestWithStatus }) {
    const source = getReleaseSource(request);
    if (!source) return null;
    const {tag, title} = RELEASE_SOURCE_TAGS[source];
    return <span title={title} style={{fontSize: '0.65em', opacity: 0.5,}}> {tag}</span>;
}

/** Asks for a new time with the status in the form, and saves the status. */
function NewTimeButton({action}: { action: (formData: FormData) => Promise<void> }) {

    const {pending} = useFormStatus();

    return (
        <Button type="submit" formAction={action} loading={pending} variant="outlined" size="small" color="warning">
            New time
        </Button>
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
