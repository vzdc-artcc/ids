import React from 'react';
import {Box, Typography} from "@mui/material";

/** A part of the status box, with up to two lines. */
export function StatusSection({children}: { children: React.ReactNode }) {
    return (
        <Box sx={{px: 1.5, display: 'flex', flexDirection: 'column', justifyContent: 'center',}}>
            {children}
        </Box>
    );
}

export function StatusLine({color, title, children}: { color?: string, title?: string, children: React.ReactNode }) {
    return (
        <Typography variant="body2" component="div" color={color} title={title} noWrap
                    sx={{display: 'flex', alignItems: 'center', gap: 0.75, fontWeight: 'bold', lineHeight: 1.5,}}>
            {children}
        </Typography>
    );
}
