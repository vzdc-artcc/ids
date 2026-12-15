'use client';
import React from 'react';
import {Box, Stack, Typography} from "@mui/material";
import Link from "next/link";
import {useNow} from "@/hooks/useNow";

const formatterFor = (timeZone: string) => new Intl.DateTimeFormat('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
    timeZone,
});

const ZONES = [
    {label: 'UTC', name: '', formatter: formatterFor('UTC')},
    {label: 'ET', name: 'EASTERN', formatter: formatterFor('America/New_York')},
];

export default function Clock() {

    const now = useNow();

    return (
        <Link href="/" style={{textDecoration: 'none', color: 'inherit',}}>
            <Stack direction="row" spacing={2} alignItems="center" sx={{flexWrap: 'wrap'}}>
                {ZONES.map((zone, index) => {
                    const [hours, minutes, seconds] = now === null ? ['--', '--', '--'] : zone.formatter.format(now).split(':');

                    return (
                        <Stack key={zone.label} direction="column" alignItems="center" sx={{color: index === 0 ? 'red' : index === 1 ? 'orange' : 'inherit'}}>
                            <Typography variant="caption" sx={{fontWeight: 700, lineHeight: 1}}>
                                {zone.name}
                            </Typography>
                            <Box sx={{display: 'flex', alignItems: 'center'}}>
                                <Typography variant={index === 0 ? 'h5' : 'body1'} sx={{width: index === 0 ? '2rem' : '1.5rem'}} textAlign="center">
                                    {hours}
                                </Typography>
                                <Typography variant={index === 0 ? 'h5' : 'body1'}>:</Typography>
                                <Typography variant={index === 0 ? 'h5' : 'body1'} sx={{width: index === 0 ? '2rem' : '1.5rem'}} textAlign="center">
                                    {minutes}
                                </Typography>
                                {index === 0 && <Typography variant="h5" sx={{width: '2rem', }} textAlign="center">
                                    :{seconds}
                                </Typography> }
                            </Box>
                        </Stack>
                    );
                })}
            </Stack>

        </Link>

    );
}
