'use client';
import React, {useState} from 'react';
import {Box, Button, Stack, TextField, Typography} from "@mui/material";
import {toast} from "react-toastify";
import FacilityPicker from "@/components/Tmu/FacilityPicker";
import {socket} from "@/lib/socket";

/** Sends messages to the queue of facilities and controllers. The recipients stay selected for the next message. */
export default function MessageBar({facilityIds, recipients, onRecipientsChange}: {
    facilityIds: string[],
    recipients: string[],
    onRecipientsChange: (recipients: string[]) => void,
}) {

    const [message, setMessage] = useState('');

    const send = (e: React.FormEvent) => {
        e.preventDefault();
        if (!message.trim()) return;
        if (recipients.length === 0) {
            toast.error('Pick who gets the message.');
            return;
        }
        // Otherwise the message would go out whenever the connection is back, which may be too late.
        if (!socket.connected) {
            toast.error('Not sent: there is no realtime connection.');
            return;
        }

        const isEveryone = facilityIds.every((id) => recipients.includes(id));
        for (const recipient of isEveryone ? ['*'] : recipients) {
            socket.emit(`msg-${recipient}`, message.trim());
        }
        toast.success(`Sent to ${isEveryone ? 'all' : recipients.join(', ')}.`);
        setMessage('');
    }

    return (
        <Box component="form" aria-label="Message" onSubmit={send} sx={{border: 1, p: 1,}}>
            <Typography variant="h6">MESSAGE</Typography>
            <FacilityPicker allIds={facilityIds} value={recipients} onChange={onRecipientsChange}
                            label="To facilities or CIDs" allowOther/>
            <Stack direction="row" spacing={1} alignItems="flex-end" sx={{mt: 0.5,}}>
                <TextField variant="standard" size="small" fullWidth label="Message" autoComplete="off" value={message}
                           onChange={(e) => setMessage(e.target.value)}/>
                <Button type="submit" variant="contained" size="small">Send</Button>
            </Stack>
        </Box>
    );
}
