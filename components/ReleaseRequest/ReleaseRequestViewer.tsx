'use client';
import React, {useEffect, useState} from 'react';
import {Box, Button, Dialog, DialogContent, DialogTitle, Divider, Grid, Stack, Typography} from "@mui/material";
import {Delete} from "@mui/icons-material";
import {toast} from "react-toastify";
import {deleteReleaseRequests, deleteReleaseRequestsById, fetchReleaseRequests} from "@/actions/release";
import MessageForm from "@/components/ReleaseRequest/MessageForm";
import ReleaseRequestButtons from "@/components/ReleaseRequest/ReleaseRequestButtons";
import ReleaseWindow from "@/components/Viewer/ReleaseWindow";
import {useNow} from "@/hooks/useNow";
import {useServerQuery} from "@/hooks/useServerQuery";
import {useSocketEvent} from "@/hooks/useSocketEvent";
import {formatZuluDate} from "@/lib/date";
import {compareByAircraftState, isReleaseExpired, shouldKeepReleaseRequest} from "@/lib/releaseRequest";
import {ReleaseRequestWithUser} from "@/types";

/** Released requests first, by release time. The others by how close the aircraft is to departure. */
const compareForTmu = (now: number) => (a: ReleaseRequestWithUser, b: ReleaseRequestWithUser) => {
    if (a.released !== b.released) return a.released ? -1 : 1;
    if (!a.released) return compareByAircraftState(a, b);
    // No release time means that the aircraft can depart at any time from now.
    return (a.releaseTime?.getTime() ?? now) - (b.releaseTime?.getTime() ?? now)
        || a.initTime.getTime() - b.initTime.getTime();
}

const groupByDestination = (requests: ReleaseRequestWithUser[]) => {
    const groups = new Map<string, ReleaseRequestWithUser[]>();
    for (const rr of requests) {
        groups.set(rr.destination, [...(groups.get(rr.destination) || []), rr]);
    }
    return [...groups].sort(([a], [b]) => a.localeCompare(b));
}

export default function ReleaseRequestViewer({initialRequests}: { initialRequests: ReleaseRequestWithUser[] }) {

    const now = useNow(10 * 1000);
    const {data, refresh} = useServerQuery('releases', fetchReleaseRequests, {initialData: initialRequests});
    const [openMessageDialog, setOpenMessageDialog] = useState(false);
    const [openDRRDialog, setOpenDRRDialog] = useState(false);

    const allRequests = now === null ? [] : (data || []);
    const releaseRequests = allRequests
        .filter((rr) => now !== null && shouldKeepReleaseRequest(rr, now))
        .sort(compareForTmu(now ?? 0));
    const expiredIds = allRequests.filter((rr) => !releaseRequests.includes(rr)).map((rr) => rr.id).join(',');

    useSocketEvent('new-release-request', refresh);
    useSocketEvent('delete-release-request', refresh);
    useSocketEvent('refresh-release', refresh);
    useSocketEvent('refresh-release-status', (rr: ReleaseRequestWithUser) => {
        refresh();
        toast.info(`${rr.callsign} release status updated.`);
    });

    useEffect(() => {
        if (!expiredIds) return;
        deleteReleaseRequestsById(expiredIds.split(',')).catch((error) => {
            console.error('Error deleting expired release requests:', error);
        });
    }, [expiredIds]);

    const deleteAll = async (past: boolean) => {
        try {
            await deleteReleaseRequests(past);
            refresh();
        } catch (error) {
            console.error('Error deleting release requests:', error);
            toast.error('Failed to delete release requests');
        }
    }

    return (
        <>
            <Stack direction="row" spacing={2} sx={{ mb: 2, }}>
                <Button variant="outlined" color="error" size="small" startIcon={<Delete />} onClick={() => deleteAll(false)}>Delete All</Button>
                <Button variant="outlined" color="warning" size="small" startIcon={<Delete />} onClick={() => deleteAll(true)}>Delete Past Released -20M</Button>
                <Button variant="contained" color="info" size="small" onClick={() => setOpenMessageDialog(true)}>MSG</Button>
                <Button variant="contained" color="secondary" size="small" onClick={() => setOpenDRRDialog(true)}>DRR</Button>
            </Stack>
            {now !== null && releaseRequests.length === 0 &&
                <Typography gutterBottom>No release requests.</Typography>
            }
            {groupByDestination(releaseRequests).map(([destination, requests]) => {
                const releasedCount = requests.filter((rr) => rr.released).length;

                return (
                    <Box key={destination} sx={{ m: 1, }}>
                        <Typography variant="h5" color="gold" fontWeight="bold" sx={{ border: 1, p: 0.5, px: 1, display: 'inline-block', }}>{destination}</Typography>
                        <Typography color="gold" sx={{ border: 1, p: 0.5, px: 1, display: 'inline-block', }}>{requests.length} TOTAL / {releasedCount} REL</Typography>
                        {requests.length > releasedCount && <Typography color="red" sx={{ border: 1, p: 0.5, px: 1, display: 'inline-block', }}>PENDING</Typography>}
                        <Box sx={{ border: 1, borderColor: 'gold', px: 1, height: 300, overflow: 'auto', }}>
                            {requests.map((releaseRequest) => (
                                <Box key={releaseRequest.id}>
                                    <Divider />
                                    <Grid container columns={16} spacing={3} alignItems="center" sx={{ minHeight: 50,  }}>
                                        <Grid size={1}>
                                            <Typography fontWeight="bold" color="cyan">{releaseRequest.origin}</Typography>
                                        </Grid>
                                        <Grid size={1}>
                                            <Typography>{releaseRequest.callsign}</Typography>
                                        </Grid>
                                        <Grid size={1}>
                                            <Typography>{formatZuluDate(releaseRequest.initTime, true)}</Typography>
                                        </Grid>
                                        <Grid size={2}>
                                            { releaseRequest.releaseTime && <Typography color={now !== null && isReleaseExpired(releaseRequest, now) ? 'red' : 'limegreen'} fontWeight="bold">{getSingleLetterCondition(releaseRequest.condition)} {formatZuluDate(releaseRequest.releaseTime, true)}</Typography> }
                                            { releaseRequest.released && !releaseRequest.releaseTime && <Typography color="limegreen" fontWeight="bold">ANY</Typography> }
                                        </Grid>
                                        <Grid size={2}>
                                            <Box sx={{ overflow: 'auto' }}>
                                                <Typography color="red">{releaseRequest.aircraftType} | {releaseRequest.initState}</Typography>
                                            </Box>
                                        </Grid>
                                        <Grid size={1}>
                                            <Box sx={{ overflow: 'auto' }}>
                                                <Typography color="red">{releaseRequest.freeText}</Typography>
                                            </Box>
                                        </Grid>
                                        <Grid size={8}>
                                            <ReleaseRequestButtons releaseRequest={releaseRequest}/>
                                        </Grid>
                                    </Grid>
                                </Box>

                            ))}
                        </Box>
                    </Box>
                );
            })}
            <Dialog open={openMessageDialog} onClose={() => setOpenMessageDialog(false)} maxWidth="sm" fullWidth>
                <DialogTitle>Send Message</DialogTitle>
                <DialogContent>
                    <MessageForm onSubmit={() => setOpenMessageDialog(false)} />
                </DialogContent>
            </Dialog>
            <Dialog open={openDRRDialog} onClose={() => setOpenDRRDialog(false)} maxWidth="lg" fullWidth>
                <DialogTitle>Manually Filed Release Form</DialogTitle>
                <DialogContent>
                    <ReleaseWindow facilityId="" onSubmit={() => setOpenDRRDialog(false)} />
                </DialogContent>
            </Dialog>
        </>
    );
}

const getSingleLetterCondition = (condition?: string | null) => {
    switch (condition) {
        case 'window':
            return '';
        case 'before':
            return 'B';
        case 'after':
            return 'A';
        default:
            return '';
    }
}
