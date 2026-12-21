import React from 'react';
import {Box} from "@mui/material";
import {NoticePart, splitRestriction} from "@/lib/ntml";

const COLORS: Record<NoticePart, string> = {
    destination: 'cyan',
    fix: '#69f0ae',
    spacing: 'white',
};

/** The text of a notice. Miles in trail show the destination, the fix, and the miles in their own colors. */
export default function NoticeText({text}: { text: string }) {
    return splitRestriction(text).map(({text: partText, part}, index) => part
        ? <Box key={index} component="span" sx={{color: COLORS[part], fontWeight: 'bold',}}>{partText}</Box>
        : partText);
}
