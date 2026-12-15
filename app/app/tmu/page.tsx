import React, {Suspense} from 'react';
import {Box, Button, CircularProgress, Stack, Typography, Accordion, AccordionSummary, AccordionDetails} from "@mui/material";
import TmuTable from "@/components/Admin/TMU/TmuTable";
import TmuConsole from "@/components/Tmu/TmuConsole";
import Link from "next/link";
import {fetchReleaseRequests} from "@/actions/release";
import {Add, Reorder, ExpandMore} from "@mui/icons-material";
import {Metadata} from "next";
import prisma from "@/lib/prisma";

export const metadata: Metadata = {
    title: 'TMU',
};

export default async function Page() {

    const [releaseRequests, facilities] = await Promise.all([
        fetchReleaseRequests(),
        prisma.facility.findMany({select: {id: true}, orderBy: {id: 'asc'}}),
    ]);

    return (
        <Stack direction="column" spacing={2}>
            <TmuConsole facilityIds={facilities.map(({id}) => id)} releaseRequests={releaseRequests}/>

            <Accordion>
                <AccordionSummary expandIcon={<ExpandMore />}>
                    <Typography variant="h5">T.M.U Notices</Typography>
                </AccordionSummary>
                <AccordionDetails>
                    <Stack direction="column" spacing={2} sx={{ width: '100%' }}>
                        <Box>
                            <Link href="/app/tmu/order" style={{color: 'inherit',}}>
                                <Button variant="outlined" color="inherit" size="small" startIcon={<Reorder/>}
                                        sx={{mr: 1,}}>Order</Button>
                            </Link>
                            <Link href="/app/tmu/new">
                                <Button variant="contained" startIcon={<Add/>}>Broadcast</Button>
                            </Link>
                        </Box>
                        <Suspense fallback={<CircularProgress />}>
                            <TmuTable/>
                        </Suspense>
                    </Stack>
                </AccordionDetails>
            </Accordion>
        </Stack>
    );

}
