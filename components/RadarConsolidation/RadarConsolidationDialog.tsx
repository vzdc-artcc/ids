'use client';
import React, {useState} from 'react';
import Consolidation from "@/components/Viewer/Consolidation";
import {Dialog, DialogContent} from "@mui/material";

/** Asks controllers for their consolidation when they open a radar page without one. */
export default function RadarConsolidationDialog({hasConsolidation}: { hasConsolidation: boolean }) {

    const [open, setOpen] = useState(!hasConsolidation);

    return (
        <Dialog open={open} onClose={() => setOpen(false)}>
            <DialogContent>
                <Consolidation onlyMe onCreateSuccess={() => setOpen(false)}/>
            </DialogContent>
        </Dialog>
    );
}
