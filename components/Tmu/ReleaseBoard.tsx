'use client';
import React, {useEffect, useState} from 'react';
import {Box, Stack, Typography} from "@mui/material";
import {toast} from "react-toastify";
import {
    deleteReleaseRequest,
    deleteReleaseRequests,
    deleteReleaseRequestsById,
    fetchReleaseRequests,
    removeReleaseTime,
    returnReleaseToOis,
    setReleaseTimes
} from "@/actions/release";
import ConfirmButton from "@/components/Tmu/ConfirmButton";
import ReleaseAddRow from "@/components/Tmu/ReleaseAddRow";
import ReleaseRow, {TIME_BOX} from "@/components/Tmu/ReleaseRow";
import ReleaseSpacing from "@/components/Tmu/ReleaseSpacing";
import {useNow} from "@/hooks/useNow";
import {useOnChange} from "@/hooks/useOnChange";
import {useServerQuery} from "@/hooks/useServerQuery";
import {useSocketEvent} from "@/hooks/useSocketEvent";
import {formatZuluDate} from "@/lib/date";
import {compareByAircraftState, shouldKeepReleaseRequest} from "@/lib/releaseRequest";
import {spaceReleaseTimes} from "@/lib/releaseTime";
import {socket} from "@/lib/socket";
import {useOisStatus} from "@/components/Providers/RealtimeProvider";
import {OIS_PROBLEM_TEXT, ReleaseRequestWithUser} from "@/types";

const HIGHLIGHT_MS = 15 * 1000;

/** Pending requests first, by how close the aircraft is to departure. Then the released ones by time. */
const compareForTmu = (a: ReleaseRequestWithUser, b: ReleaseRequestWithUser) => {
    if (a.released !== b.released) return a.released ? 1 : -1;
    if (!a.released) return compareByAircraftState(a, b);
    // Aircraft that can depart at any time go first.
    return (a.releaseTime?.getTime() ?? 0) - (b.releaseTime?.getTime() ?? 0)
        || a.initTime.getTime() - b.initTime.getTime();
}

const groupByDestination = (requests: ReleaseRequestWithUser[]) => {
    const groups = new Map<string, ReleaseRequestWithUser[]>();
    for (const request of requests) {
        groups.set(request.destination, [...(groups.get(request.destination) || []), request]);
    }
    return [...groups].sort(([a], [b]) => a.localeCompare(b));
}

const getLastRelease = (requests: ReleaseRequestWithUser[]) => {
    const times = requests.flatMap(({releaseTime}) => releaseTime ? [releaseTime.getTime()] : []);
    return times.length > 0 ? new Date(Math.max(...times)) : undefined;
}

const isTimeBox = (element: EventTarget | null) => element instanceof HTMLElement && element.hasAttribute(TIME_BOX);

export default function ReleaseBoard({initialRequests, autoReleases, onAddress}: {
    initialRequests: ReleaseRequestWithUser[],
    /** Whether most requests get their time from OIS. */
    autoReleases: boolean,
    /** Called with the facility that the TMU wants to send a message to. */
    onAddress: (facility: string) => void,
}) {

    const now = useNow(10 * 1000);
    const oisProblem = useOisStatus()?.problem;
    const {data, refresh} = useServerQuery('releases', fetchReleaseRequests, {initialData: initialRequests});
    const [selectedIds, setSelectedIds] = useState<string[]>([]);
    const [highlightedIds, setHighlightedIds] = useState<string[]>([]);
    // The order from when the TMU started typing times, so that the lines do not move in the meantime.
    const [fixedOrder, setFixedOrder] = useState<string[]>();

    useSocketEvent('new-release-request', refresh);
    useSocketEvent('delete-release-request', refresh);
    useSocketEvent('refresh-release', refresh);
    useSocketEvent('refresh-release-status', refresh);

    useOnChange(data && Object.fromEntries(data.map(({id, initState, freeText}) => [id, {initState, freeText}])), (changes) => {
        const ids = changes.filter(({to}) => to).map(({key}) => key);
        if (ids.length === 0) return;
        setHighlightedIds((current) => [...current, ...ids]);
        setTimeout(() => setHighlightedIds((current) => current.filter((id) => !ids.includes(id))), HIGHLIGHT_MS);
    });

    const allRequests = now === null ? [] : (data || []);
    const keptRequests = allRequests.filter((request) => now !== null && shouldKeepReleaseRequest(request, now));
    const expiredIds = allRequests.filter((request) => !keptRequests.includes(request)).map(({id}) => id).join(',');
    const pendingCount = keptRequests.filter(({released}) => !released).length;

    const getFixedPosition = ({id}: ReleaseRequestWithUser) =>
        fixedOrder?.includes(id) ? fixedOrder.indexOf(id) : Infinity;
    const requests = keptRequests.sort((a, b) => {
        const [positionA, positionB] = [getFixedPosition(a), getFixedPosition(b)];
        return positionA === positionB ? compareForTmu(a, b) : positionA - positionB;
    });

    useEffect(() => {
        if (!expiredIds) return;
        deleteReleaseRequestsById(expiredIds.split(',')).catch((error) => {
            console.error('Error deleting expired release requests:', error);
        });
    }, [expiredIds]);

    useEffect(() => {
        document.title = pendingCount > 0 ? `(${pendingCount}) TMU` : 'TMU';
    }, [pendingCount]);

    /** Runs a change, and tells everyone about it with one event. */
    const save = async (change: () => Promise<unknown>, event: string) => {
        try {
            await change();
            socket.emit(event);
        } catch (error) {
            console.error('Error saving releases:', error);
            toast.error('The change was not saved. Try again.');
        }
        refresh();
    }

    const handleSelect = (id: string, selected: boolean) =>
        setSelectedIds((ids) => selected ? [...ids, id] : ids.filter((selectedId) => selectedId !== id));

    const handleSpace = (ids: string[], first: Date, minutes: number) => {
        setSelectedIds((selected) => selected.filter((id) => !ids.includes(id)));
        return save(() => setReleaseTimes(spaceReleaseTimes(ids, first, minutes)), 'refresh-release');
    }

    return (
        <Box sx={{border: 1, p: 1,}}
             onFocus={(e) => isTimeBox(e.target) && !fixedOrder && setFixedOrder(requests.map(({id}) => id))}
             onBlur={(e) => !isTimeBox(e.relatedTarget) && setFixedOrder(undefined)}>
            <Stack direction="row" spacing={1} alignItems="center">
                <Typography variant="h6" sx={{flex: 1,}}>RELEASES {pendingCount > 0 &&
                    <span style={{color: 'gold',}}>{pendingCount} PENDING</span>}</Typography>
                <ConfirmButton title="Deletes releases that are more than 20 minutes old"
                               onConfirm={() => save(() => deleteReleaseRequests(true), 'delete-release-request')}>
                    Clear past
                </ConfirmButton>
                <ConfirmButton onConfirm={() => save(() => deleteReleaseRequests(false), 'delete-release-request')}>
                    Clear all
                </ConfirmButton>
            </Stack>
            {autoReleases && oisProblem && <Typography fontSize={13} color="#ff5252" fontWeight="bold">
                OIS {OIS_PROBLEM_TEXT[oisProblem]}{oisProblem === 'SYNC' ? '.' : ': NEW REQUESTS WAIT FOR THE TMU.'}
            </Typography>}
            <Typography fontSize={12} color="darkgray">
                Type 2300, +5, NOW, or ANY. Add B for before or A for after: B2300, A+10. Enter saves and goes to the next one.
            </Typography>
            {now !== null && requests.length === 0 && <Typography sx={{my: 1,}}>No release requests.</Typography>}
            {now !== null && groupByDestination(requests).map(([destination, group]) => {
                const groupPendingCount = group.filter(({released}) => !released).length;
                const selected = group.map(({id}) => id).filter((id) => selectedIds.includes(id));
                const lastRelease = getLastRelease(group);

                return (
                    <Box key={destination} role="group" aria-label={destination} sx={{mt: 1,}}>
                        <Stack direction="row" spacing={1} alignItems="baseline">
                            <Typography color="gold" fontWeight="bold" fontSize={18}>{destination}</Typography>
                            <Typography fontSize={13} color="darkgray">
                                {group.length} TOTAL
                                {groupPendingCount > 0 && <span style={{color: 'gold',}}> · {groupPendingCount} PENDING</span>}
                                {lastRelease && ` · LAST ${formatZuluDate(lastRelease, true)}`}
                            </Typography>
                        </Stack>
                        {group.map((request) => (
                            <ReleaseRow key={request.id} request={request} now={now}
                                        highlighted={highlightedIds.includes(request.id)}
                                        selected={selected.includes(request.id)}
                                        onSelect={(isSelected) => handleSelect(request.id, isSelected)}
                                        onRelease={(release) => save(() => setReleaseTimes([{id: request.id, ...release}]), 'refresh-release')}
                                        onRevoke={() => save(() => removeReleaseTime(request.id), 'refresh-release')}
                                        onAuto={autoReleases ? () => save(async () => {
                                            const result = await returnReleaseToOis(request.id);
                                            if ('error' in result) toast.error(result.error);
                                        }, 'refresh-release') : undefined}
                                        onDelete={() => save(() => deleteReleaseRequest(request.id), 'delete-release-request')}
                                        onAddress={() => onAddress(request.initFacility)}/>
                        ))}
                        {selected.length > 0 &&
                            <ReleaseSpacing count={selected.length} now={now}
                                            lastRelease={getLastRelease(group.filter(({id}) => !selected.includes(id)))}
                                            onSpace={(first, minutes) => handleSpace(selected, first, minutes)}/>}
                    </Box>
                );
            })}
            <ReleaseAddRow onAdded={refresh}/>
        </Box>
    );
}
