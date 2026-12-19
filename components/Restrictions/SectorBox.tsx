import React from 'react';
import {Typography} from "@mui/material";
import {isSector} from "@/lib/restrictions";

// The colors of the sector headers in the SOP.
const COLORS: Record<string, { backgroundColor: string, color: string }> = {
    '05': {backgroundColor: '#dae3f3', color: 'black'},
    '09': {backgroundColor: '#c55a11', color: 'white'},
    '12': {backgroundColor: '#843c0c', color: 'white'},
    '17': {backgroundColor: '#548235', color: 'white'},
    '19': {backgroundColor: '#375623', color: 'white'},
    '20': {backgroundColor: '#b4c7e7', color: 'black'},
    '32': {backgroundColor: '#203864', color: 'white'},
    '36': {backgroundColor: '#f4b183', color: 'black'},
    '37': {backgroundColor: '#8faadc', color: 'black'},
    '51': {backgroundColor: '#c5e0b4', color: 'black'},
    '52': {backgroundColor: '#2f5597', color: 'white'},
    '54': {backgroundColor: '#f8cbad', color: 'black'},
    '58': {backgroundColor: '#a9d18e', color: 'black'},
    '59': {backgroundColor: '#e2f0d9', color: 'black'},
};

/** A sector in its color, or a facility outside of ZDC with a dashed border. */
export default function SectorBox({id, small}: { id: string, small?: boolean }) {
    return (
        <Typography component="span" sx={{
            display: 'inline-block',
            minWidth: small ? 28 : 48,
            px: small ? 0.5 : 1,
            py: small ? 0 : 0.25,
            textAlign: 'center',
            fontSize: small ? 12 : 18,
            fontWeight: 'bold',
            lineHeight: 1.5,
            whiteSpace: 'nowrap',
            ...(COLORS[id] ?? {backgroundColor: '#2e2e2e', color: 'white'}),
            ...(!isSector(id) && {outline: '1px dashed gray', outlineOffset: '-1px',}),
        }}>{id}</Typography>
    );
}
