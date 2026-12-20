'use client';
import React, {useRef, useState, useTransition} from 'react';
import {Box, Button, IconButton, InputAdornment, InputBase, NativeSelect, Stack, TextField, Typography} from "@mui/material";
import {Close, Search} from "@mui/icons-material";
import {toast} from "react-toastify";
import {createReleaseRequest, peekRelease, ReleasePeek} from "@/actions/release";
import {getReleaseTimeText, RELEASE_SOURCE_TAGS} from "@/lib/releaseRequest";
import {socket} from "@/lib/socket";
import {AIRCRAFT_STATES, AIRCRAFT_TYPES} from "@/types";

/**
 * Shows the release time of any callsign without requesting one, and can then request it.
 * Compact: small, for the bottom of the release widget. Its result opens upward.
 */
export default function ReleasePeekField({facility, compact = false}: { facility: string, compact?: boolean }) {

    const [callsign, setCallsign] = useState('');
    const [peek, setPeek] = useState<ReleasePeek>();
    const [pending, startTransition] = useTransition();
    // Changes with the field and with every search, so that an answer which comes too late is not shown.
    const latestSearch = useRef(0);

    const search = () => {
        if (!callsign.trim()) return;
        const id = ++latestSearch.current;
        startTransition(async () => {
            try {
                const result = await peekRelease(callsign);
                if (id === latestSearch.current) setPeek(result);
            } catch {
                if (id === latestSearch.current) toast.error('Could not look up the release.');
            }
        });
    }

    // After a request, the peek would only go stale: the request's own line shows the time.
    const clear = () => {
        latestSearch.current++;
        setCallsign('');
        setPeek(undefined);
    }

    const onChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        setCallsign(e.target.value.toUpperCase());
        // A result stays only with the callsign it is for.
        latestSearch.current++;
        setPeek(undefined);
    }
    const onKeyDown = (e: React.KeyboardEvent) => {
        if (e.key === 'Enter') search();
        if (e.key === 'Escape') clear();
    }
    const button = (
        <IconButton size="small" onClick={search} loading={pending} aria-label="Peek at the release" sx={compact ? {p: 0,} : undefined}>
            <Search sx={{fontSize: compact ? 14 : 20,}}/>
        </IconButton>
    );
    const releaseColor = peek?.release.startsWith('REL') ? 'limegreen' : 'gold';

    if (compact) {
        return (
            // Typography, so the result has the theme's font and not the browser's.
            <Typography component="div" sx={{fontSize: 16, lineHeight: 1.3, px: 0.5,}}>
                {/* Above the input, so the input stays in place when a result opens. */}
                {peek && <Box aria-live="polite" sx={{pt: 0.25, overflowWrap: 'anywhere',}}>
                    <Stack direction="row" justifyContent="space-between" alignItems="center">
                        <span title={peek.filed}><b>{peek.callsign}</b>{peek.route && ` ${peek.route}`}</span>
                        <IconButton size="small" onClick={clear} aria-label="Clear the peek" sx={{p: 0,}}>
                            <Close sx={{fontSize: 14,}}/>
                        </IconButton>
                    </Stack>
                    <Box sx={{color: releaseColor,}}>{peek.release}<SourceTag peek={peek}/></Box>
                    {peek.requestable && <RequestFromPeek peek={peek} facility={facility} compact onDone={clear}/>}
                </Box>}
                <InputBase
                    value={callsign}
                    onChange={onChange}
                    onKeyDown={onKeyDown}
                    placeholder="CALLSIGN RELEASE TIME"
                    autoComplete="off"
                    fullWidth
                    endAdornment={button}
                    inputProps={{'aria-label': 'Peek at the release of a callsign', style: {padding: 0,}}}
                    sx={{fontSize: 16,}}
                />
            </Typography>
        );
    }

    return (
        <Box>
            <TextField
                size="small"
                label="PEEK"
                placeholder="Callsign"
                helperText="See a release time without requesting one."
                value={callsign}
                onChange={onChange}
                onKeyDown={onKeyDown}
                fullWidth
                autoComplete="off"
                slotProps={{input: {endAdornment: <InputAdornment position="end">{button}</InputAdornment>,},}}
            />
            {peek && <Box aria-live="polite" sx={{mt: 0.5,}}>
                <Typography fontWeight="bold">
                    {peek.callsign}{peek.filed && <span style={{fontWeight: 'normal',}}> · {peek.filed}</span>}
                </Typography>
                <Typography color={releaseColor}>
                    {peek.release}<SourceTag peek={peek}/>
                </Typography>
                {peek.requestable && <RequestFromPeek peek={peek} facility={facility} onDone={clear}/>}
            </Box>}
        </Box>
    );
}

/** Requests the release of a peeked flight, with its filed departure and destination. */
function RequestFromPeek({peek, facility, compact = false, onDone}: {
    peek: ReleasePeek,
    facility: string,
    compact?: boolean,
    /** Called once the request is made. */
    onDone: () => void,
}) {

    const [initState, setInitState] = useState('PUSH');
    const [aircraftType, setAircraftType] = useState('J');
    const [pending, startTransition] = useTransition();

    const submit = () => startTransition(async () => {
        const form = new FormData();
        form.set('callsign', peek.callsign);
        form.set('origin', peek.requestable!.origin);
        form.set('destination', peek.requestable!.destination);
        form.set('initState', initState);
        form.set('aircraftType', aircraftType);
        form.set('freeText', '');
        try {
            const {request, errors} = await createReleaseRequest(facility, form);
            if (errors || !request) {
                toast.error(errors?.map((e) => e.message).join('\n') || 'Could not request the release.');
                return;
            }
            socket.emit('new-release-request', request.id);
            toast.success(request.released
                ? `${request.callsign} REL ${getReleaseTimeText(request)}`
                : `${request.callsign} FROM ${request.origin} -> ${request.destination}, AWAITING TMU`);
            onDone();
        } catch {
            toast.error('Could not request the release.');
        }
    });

    const fontSize = compact ? 12 : 14;
    return (
        <Stack direction="row" spacing={1} alignItems="center" useFlexGap flexWrap="wrap" sx={{mt: compact ? 0.25 : 1,}}>
            <NativeSelect value={initState} onChange={(e) => setInitState(e.target.value)}
                          inputProps={{'aria-label': 'Status'}} sx={{fontSize,}}>
                {AIRCRAFT_STATES.map((state) => <option key={state} value={state}>{state}</option>)}
            </NativeSelect>
            <NativeSelect value={aircraftType} onChange={(e) => setAircraftType(e.target.value)}
                          inputProps={{'aria-label': 'Aircraft type'}} sx={{fontSize,}}>
                {Object.entries(AIRCRAFT_TYPES).map(([type, name]) => <option key={type} value={type}>{name}</option>)}
            </NativeSelect>
            <Button size="small" color="inherit" variant="outlined" onClick={submit} loading={pending}
                    sx={compact ? {py: 0, minWidth: 0, fontSize: 11,} : undefined}>
                Request Release
            </Button>
        </Stack>
    );
}

function SourceTag({peek}: { peek: ReleasePeek }) {
    if (!peek.source) return null;
    const {tag, title} = RELEASE_SOURCE_TAGS[peek.source];
    return <span title={title} style={{fontSize: '0.75em', opacity: 0.5,}}> {tag}</span>;
}
