'use client';
import React from 'react';
import {Button, ButtonGroup, Stack} from "@mui/material";
import {deleteReleaseRequest, removeReleaseTime, setReleaseTime} from "@/actions/release";
import {socket} from "@/lib/socket";
import {toast} from "react-toastify";
import {Delete} from "@mui/icons-material";
import {ReleaseRequestWithUser} from "@/types";

type ReleaseMode = 'window' | 'before' | 'after';

/** The next time it is HHMM zulu, or null if the input is not a time. */
const parseZuluTime = (input: string): Date | null => {
    const match = input.trim().match(/^([01]\d|2[0-3]):?([0-5]\d)Z?$/i);
    if (!match) return null;

    const date = new Date();
    date.setUTCHours(Number(match[1]), Number(match[2]), 0, 0);
    if (date.getTime() < Date.now()) {
        date.setUTCDate(date.getUTCDate() + 1);
    }
    return date;
}

export default function ReleaseRequestButtons({releaseRequest}: { releaseRequest: ReleaseRequestWithUser }) {

    const onDeleteReleaseRequest = async () => {
        if (await deleteReleaseRequest(releaseRequest.id)) {
            socket.emit('delete-release-request', releaseRequest.id);
        }
    }

    const onInfo = () => {
        toast.info(`Requested by ${releaseRequest.initFacility} - ${releaseRequest.startedBy.firstName} ${releaseRequest.startedBy.lastName} (${releaseRequest.startedBy.cid})`)
    }

    const updateReleaseTime = async (mode: ReleaseMode, time?: Date) => {
        const r = await setReleaseTime(releaseRequest.id, mode, time);

        socket.emit('refresh-release', r);
    }

    const revokeReleaseTime = async () => {
        const r = await removeReleaseTime(releaseRequest.id);

        socket.emit('refresh-release', r);
    }

    const promptForTime = async (message: string, mode: ReleaseMode) => {
        const input = prompt(message);
        if (!input) return;

        const time = parseZuluTime(input);
        if (!time) {
            toast.error(`"${input}" is not a valid ZULU time.`);
            return;
        }
        await updateReleaseTime(mode, time);
    }

    const promptForMinutes = async (message: string, mode: ReleaseMode) => {
        const minutes = Number(prompt(message));
        if (minutes > 0) {
            await updateReleaseTime(mode, new Date(Date.now() + 1000 * 60 * minutes));
        }
    }

    return (
        <Stack direction="column" alignItems="flex-end">
            <ButtonGroup variant="outlined" size="small">
                <Button color="success" onClick={() => updateReleaseTime('window')} sx={{width: 50,}}>ANY</Button>
                <Button color="success" onClick={() => updateReleaseTime('window', new Date())}
                        sx={{width: 50,}}>NOW</Button>
                <Button color="success"
                        onClick={() => updateReleaseTime('window', new Date(Date.now() + 1000 * 60 * 5))}
                        sx={{width: 50,}}>N+5</Button>

                <Button color="info" onClick={onInfo} sx={{width: 50,}}>{releaseRequest.initFacility}</Button>
                <Button color="error" onClick={revokeReleaseTime} sx={{width: 50,}}>X</Button>
                <Button color="error" onClick={onDeleteReleaseRequest} sx={{width: 50,}}><Delete
                    fontSize="small"/></Button>
            </ButtonGroup>
            <ButtonGroup variant="outlined" size="small">
                <Button color="secondary" sx={{width: 50,}}
                        onClick={() => promptForTime("Enter ZULU time (Ex. 2300):", 'window')}>TIME</Button>
                <Button color="secondary" sx={{width: 50,}}
                        onClick={() => promptForTime("Release BEFORE ZULU time (Ex. 2300):", 'before')}>TB</Button>
                <Button color="secondary" sx={{width: 50,}}
                        onClick={() => promptForTime("Release AFTER ZULU time (Ex. 2300):", 'after')}>TA</Button>
                <Button color="warning" sx={{width: 50,}}
                        onClick={() => promptForMinutes("Released X minutes from NOW:", 'window')}>MINS</Button>
                <Button color="warning" sx={{width: 50,}}
                        onClick={() => promptForMinutes("Released before X minutes from NOW:", 'before')}>MB</Button>
                <Button color="warning" sx={{width: 50,}}
                        onClick={() => promptForMinutes("Released after X minutes from NOW:", 'after')}>MA</Button>
            </ButtonGroup>
        </Stack>
    );
}
