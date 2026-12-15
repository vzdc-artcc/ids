'use client';
import React, {useState} from 'react';
import {Button, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle} from "@mui/material";
import {useSocketEvent} from "@/hooks/useSocketEvent";
import {playSound} from "@/lib/sound";

export default function MessageListener({facility, cid}: { facility: string, cid: string }) {

    const [open, setOpen] = useState(false);
    const [message, setMessage] = useState<string>();

    const handleMessage = (newMessage: string) => {
        setMessage(newMessage);
        setOpen(true);
        playSound('new_message');
    };

    useSocketEvent(`msg-${facility}`, handleMessage);
    useSocketEvent(`msg-${cid}`, handleMessage);
    useSocketEvent('msg-*', handleMessage);

    return (
        <Dialog open={open}>
            <DialogTitle>Message from TMU</DialogTitle>
            <DialogContent>
                <DialogContentText>{message}</DialogContentText>
            </DialogContent>
            <DialogActions>
                <Button onClick={() => setOpen(false)} color="inherit">Close</Button>
            </DialogActions>
        </Dialog>
    );
}
