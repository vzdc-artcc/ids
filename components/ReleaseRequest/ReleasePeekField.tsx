'use client';
import React, {useState, useTransition} from 'react';
import {Box, Button, IconButton, InputAdornment, InputBase, NativeSelect, Stack, TextField, Typography} from "@mui/material";
import {Search} from "@mui/icons-material";
import {toast} from "react-toastify";
import {createReleaseRequest, peekRelease, ReleasePeek} from "@/actions/release";
import {getReleaseTimeText, RELEASE_SOURCE_TAGS} from "@/lib/releaseRequest";
import {socket} from "@/lib/socket";
import {AIRCRAFT_STATES, AIRCRAFT_TYPES} from "@/types";

/**
 * Shows the release time of any callsign without requesting one, and can then request it.
 * Compact: small, for the release widget.
 */
export default function ReleasePeekField({facility, compact = false}: { facility: string, compact?: boolean }) {

    const [callsign, setCallsign] = useState('');
    const [peek, setPeek] = useState<ReleasePeek>();
    const [pending, startTransition] = useTransition();

    const search = () => {
        if (!callsign.trim()) return;
        startTransition(async () => {
            try {
                setPeek(await peekRelease(callsign));
            } catch {
                toast.error('Could not look up the release.');
            }
        });
    }

    // After a request, the peek would only go stale: the request's own line shows the time.
    const clear = () => {
        setCallsign('');
        setPeek(undefined);
    }

    const onChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        setCallsign(e.target.value.toUpperCase());
        // A result stays only with the callsign it is for.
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
            <Typography component="div" sx={{fontSize: 12, lineHeight: 1.3,}}>
                <InputBase
                    value={callsign}
                    onChange={onChange}
                    onKeyDown={onKeyDown}
                    placeholder="PEEK CALLSIGN"
                    autoComplete="off"
                    endAdornment={button}
                    inputProps={{'aria-label': 'Peek at the release of a callsign', style: {padding: 0,}}}
                    sx={{fontSize: 12, width: 130, borderBottom: 1, borderColor: 'divider',}}
                />
                {peek && <Box component="span" aria-live="polite" title={peek.filed} sx={{ml: 1,}}>
                    <b>{peek.callsign}</b>{peek.route && ` ${peek.route}`} <span style={{color: releaseColor,}}>{peek.release}</span>
                    <SourceTag peek={peek}/>
                </Box>}
                {peek?.requestable && <RequestFromPeek peek={peek} facility={facility} compact onDone={clear}/>}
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
        <Stack direction="row" spacing={1} alignItems="center" sx={{mt: compact ? 0.25 : 1,}}>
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
