import React from 'react';
import {Grid, Typography} from "@mui/material";
import AdminMenu from "@/components/Admin/AdminMenu";
import {Metadata} from "next";
import {getIsStaff, getSession} from "@/lib/session";

export const metadata: Metadata = {
    title: 'Admin | vZDC IDS',
    description: 'vZDC IDS admin page',
};

export default async function Layout({children}: { children: React.ReactNode }) {

    const session = await getSession();

    if (!session) {
        return <Typography>Only members of the ARTCC can access the IDS. Login to continue.</Typography>
    }

    if (!await getIsStaff(session.user.cid)) {
        return <Typography>Only staff members of the ARTCC can access the admin section</Typography>
    }

    return (
        <Grid container columns={9} spacing={2} sx={{mt: 2,}}>
            <Grid size={{xs: 9, lg: 2,}}>
                <AdminMenu/>
            </Grid>
            <Grid size="grow">
                {children}
            </Grid>
        </Grid>
    );
}