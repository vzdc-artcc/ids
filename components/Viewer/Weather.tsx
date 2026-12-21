'use client';
import React from 'react';
import {Box, Chip, Stack, Typography} from "@mui/material";
import {useNow} from "@/hooks/useNow";
import {useSigmets} from "@/hooks/useSigmets";
import type {Sigmet} from "@/lib/sigmet";

const HAZARD_COLORS: Record<string, string> = {
    CONV: '#f57c00',
    TURB: '#fbc02d',
    ICE: '#29b6f6',
};

function SigmetCard({sigmet}: { sigmet: Sigmet }) {
    const {name, region, hazard, altitudes, movement, validFrom, validUntil, text} = sigmet;

    return (
        <Box sx={{
            border: 1,
            borderColor: region === 'Eastern' ? 'red' : 'gray',
            p: 1,
            mb: 1,
        }}>
            <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" sx={{mb: 1}}>
                <Typography variant="subtitle2" fontWeight="bold">
                    {name}
                </Typography>
                <Chip
                    label={hazard}
                    size="small"
                    sx={{
                        backgroundColor: HAZARD_COLORS[hazard] ?? '#90a4ae',
                        color: 'black',
                    }}
                />
                {[region, altitudes, movement].filter(Boolean).map((detail) => (
                    <Typography key={detail} variant="caption" color="text.secondary">
                        {detail}
                    </Typography>
                ))}
                <Typography variant="caption" color="text.secondary" sx={{ml: 'auto !important'}}>
                    {validFrom}–{validUntil}
                </Typography>
            </Stack>
            <Typography sx={{
                fontFamily: 'monospace',
                fontSize: '0.78rem',
                whiteSpace: 'pre-wrap',
                wordBreak: 'break-word',
                color: 'text.primary',
            }}>
                {text}
            </Typography>
        </Box>
    );
}

// Weather.gov publishes new loops every couple of minutes, and each one is over a megabyte.
const RADAR_REFRESH_MS = 2 * 60 * 1000;

const RADAR_LOOPS = [
    {region: 'NORTHEAST', alt: 'Northeast radar', flex: '1 1 300px', maxWidth: 600},
    {region: 'SOUTHEAST', alt: 'Southeast radar', flex: '1 1 300px', maxWidth: 600},
    {region: 'CONUS', alt: 'CONUS radar', flex: '1 1 600px', maxWidth: 900},
];

export default function Weather() {
    const cacheBuster = useNow(RADAR_REFRESH_MS);
    const sigmets = useSigmets();

    return (
        <Box>
            <Typography textAlign="center" variant="subtitle2">
                Page might need to be refreshed for up to date data. Check the footer of each feed to confirm that it is
                current.
            </Typography>

            <Stack direction="row" flexWrap="wrap" justifyContent="center"
                   sx={{width: '100%', boxSizing: 'border-box'}}>
                {cacheBuster !== null && RADAR_LOOPS.map(({region, alt, flex, maxWidth}) => (
                    <Box key={region} sx={{p: 1, boxSizing: 'border-box', flex, minWidth: 0, maxWidth,}}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img style={{
                            width: '100%',
                            height: 'auto',
                            display: 'block',
                            objectFit: 'contain',
                            boxSizing: 'border-box',
                        }} src={`https://radar.weather.gov/ridge/standard/${region}_loop.gif?t=${cacheBuster}`}
                             alt={alt}/>
                    </Box>
                ))}
            </Stack>
            <Box sx={{px: 1, mt: 1}}>
                <Typography variant="h6" gutterBottom>
                    SIGMETs{' '}
                    {sigmets && <Typography component="span" variant="caption" color="text.secondary">
                        ({sigmets.length} active)
                    </Typography>}
                </Typography>
                {!sigmets && <Typography variant="body2" color="text.secondary" sx={{pl: 1}}>Loading...</Typography>}
                {sigmets?.length === 0 && <Typography variant="body2" color="text.secondary" sx={{pl: 1}}>
                    No active SIGMETs.
                </Typography>}
                {sigmets?.map((sigmet) => <SigmetCard key={sigmet.id} sigmet={sigmet}/>)}
            </Box>
        </Box>
    );
}
