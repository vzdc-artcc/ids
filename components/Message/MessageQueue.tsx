'use client';
import React from 'react';
import {Box, Button, ButtonBase, Stack, Typography} from "@mui/material";
import {keyframes} from "@mui/material/styles";
import {useMessages} from "@/components/Providers/MessagesProvider";
import {formatZuluDate} from "@/lib/date";
import type {Message, MessagePriority} from "@/lib/messageStore";

const PRIORITIES: MessagePriority[] = ['high', 'medium', 'low'];

// The count is brighter than the lines, because it is text on the dark page.
const COLORS: Record<MessagePriority, { background: string, text: string, count: string }> = {
    high: {background: '#d50000', text: 'white', count: '#ff5252'},
    medium: {background: '#ffa726', text: 'black', count: '#ffa726'},
    low: {background: '#1565c0', text: 'white', count: '#64b5f6'},
};

// How many seconds each priority flashes.
const FLASHES: Record<MessagePriority, number | 'infinite'> = {
    high: 'infinite',
    medium: 15,
    low: 0,
};

const flash = keyframes`
    50% {
        background-color: transparent;
        color: white;
    }
`;

/** The messages of the page, newest first. A click acknowledges a message, which keeps it as a dimmed line. */
export default function MessageQueue() {

    const {messages, acknowledge, acknowledgeAll} = useMessages();
    const pending = messages.filter((message) => !message.acknowledged);
    const highestPriority = PRIORITIES.find((priority) => pending.some((message) => message.priority === priority));

    return (
        <Box sx={{flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column',}}>
            <Stack direction="row" justifyContent="space-between" alignItems="center">
                <Typography variant="h6">MESSAGES {highestPriority && <span
                    style={{color: COLORS[highestPriority].count}}>({pending.length})</span>}</Typography>
                <Button size="small" color="inherit" sx={{py: 0,}} disabled={pending.length === 0}
                        onClick={acknowledgeAll}>ACK ALL</Button>
            </Stack>
            <Box role="log" aria-label="Messages" sx={{flex: 1, minHeight: 0, overflowY: 'auto',}}>
                {messages.map((message) => (
                    <MessageLine key={message.id} message={message} onAcknowledge={() => acknowledge(message.id)}/>
                ))}
            </Box>
        </Box>
    );
}

function MessageLine({message, onAcknowledge}: { message: Message, onAcknowledge: () => void }) {

    const {text, time, priority, wrap, acknowledged} = message;
    const line = `${formatZuluDate(new Date(time), true)} ${text}`;
    const layout = {
        display: 'block',
        boxSizing: 'border-box',
        width: '100%',
        px: 0.5,
        fontFamily: 'fontFamily',
        fontSize: 13,
        lineHeight: '18px',
        textAlign: 'left',
    };
    const oneLine = {whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',};

    if (acknowledged) {
        return <Box title={line} sx={{...layout, ...oneLine, color: 'darkgray',}}>{line}</Box>;
    }

    return (
        <ButtonBase title={wrap ? 'Acknowledge' : line} onClick={onAcknowledge} sx={{
            ...layout,
            ...(wrap ? {overflowWrap: 'anywhere',} : oneLine),
            mb: '1px',
            fontWeight: 'bold',
            backgroundColor: COLORS[priority].background,
            color: COLORS[priority].text,
            animation: `${flash} 1s steps(1, end) ${FLASHES[priority]}`,
            '@media (prefers-reduced-motion: reduce)': {animation: 'none',},
        }}>{line}</ButtonBase>
    );
}
