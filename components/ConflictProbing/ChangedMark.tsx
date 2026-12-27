import React from 'react';
import {Box} from "@mui/material";

/** For a conflict that changed after it was acknowledged. */
export default function ChangedMark() {
    return (
        <Box component="span" sx={{mr: '3px', px: '3px', fontSize: 10, borderRadius: '3px', bgcolor: '#eceff1', color: '#111',}}>!</Box>
    );
}
