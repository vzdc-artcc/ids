'use client';
import React, {useRef} from 'react';
import {Button, MenuItem, Stack, TextField} from "@mui/material";
import {toast} from "react-toastify";
import {createReleaseRequest} from "@/actions/release";
import {socket} from "@/lib/socket";
import {AIRCRAFT_STATES, AIRCRAFT_TYPES} from "@/types";

/** Adds a release request on behalf of a facility. */
export default function ReleaseAddRow({onAdded}: { onAdded: () => void }) {

    const formRef = useRef<HTMLFormElement>(null);

    const submit = async (formData: FormData) => {
        try {
            const {request, errors} = await createReleaseRequest(formData.get('origin') as string, formData);
            if (errors) {
                toast.error(errors.map((error) => error.message).join('. '));
                return;
            }

            socket.emit('new-release-request', request.id);
            onAdded();
            formRef.current?.querySelector('input')?.focus();
        } catch (error) {
            // An error in a form action would replace the whole page.
            console.error('Error adding the release request:', error);
            toast.error('The request may not have been added. Check the list and try again.');
            onAdded();
        }
    }

    const field = {variant: 'standard', color: 'warning', size: 'small', autoComplete: 'off',} as const;

    return (
        <Stack component="form" aria-label="Add release request" ref={formRef} action={submit} direction="row" spacing={1}
               alignItems="flex-end" sx={{borderTop: 1, pt: 0.5, mt: 1,}}>
            <TextField {...field} name="callsign" label="Callsign" required sx={{width: 100,}}/>
            <TextField {...field} name="origin" label="From" required sx={{width: 70,}}
                       title="Use the facility ID (ZDC, PCT, KDCA), so that the facility sees the request."/>
            <TextField {...field} name="destination" label="To" required sx={{width: 70,}}/>
            <TextField {...field} name="initState" label="Status" select defaultValue="PUSH" sx={{width: 80,}}>
                {AIRCRAFT_STATES.map((state) => <MenuItem key={state} value={state}>{state}</MenuItem>)}
            </TextField>
            <TextField {...field} name="aircraftType" label="Type" select defaultValue="J" sx={{width: 110,}}>
                {Object.entries(AIRCRAFT_TYPES).map(([type, name]) => <MenuItem key={type} value={type}>{name}</MenuItem>)}
            </TextField>
            <TextField {...field} name="freeText" label="Free text" sx={{flex: 1,}}/>
            <Button type="submit" variant="contained" size="small">Add</Button>
        </Stack>
    );
}
