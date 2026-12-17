import React from 'react';
import {AppBar, Button, Divider, Stack, Toolbar} from "@mui/material";
import Logo from "@/components/Navbar/Logo";
import LoginButton from "@/components/Navbar/LoginButton";
import AppPickerMenu from "@/components/AppPicker/AppPickerMenu";
import config from '@/package.json' with {type: 'json'};
import {getIsStaff, getSession} from "@/lib/session";
import Link from "next/link";
import type {Consolidation} from "@/types";
import NavConsolidationDeleteButton from "@/components/Navbar/NavConsolidationDeleteButton";
import DataStatus from "@/components/Navbar/DataStatus";
import {StatusLine, StatusSection} from "@/components/Navbar/StatusSection";
import Clock from "@/components/Navbar/Clock";

const {DEV_MODE} = process.env;
const TRAINING_MODE = process.env['TRAINING_MODE'] === 'true';

export default async function Navbar({activeConsol}: {activeConsol?: Consolidation | null}) {

    const session = await getSession();
    const isStaff = !!session && await getIsStaff(session.user.cid);

    return (
        <AppBar position="sticky" sx={{display: {xs: 'none', lg: 'block'}}}>
            <Toolbar>
                {session ? <Clock/> : <Logo/>}
                <Stack direction="row" divider={<Divider orientation="vertical" flexItem/>}
                       sx={{ml: 4, py: 0.5, border: 1, borderColor: TRAINING_MODE ? 'hotpink' : 'divider',}}>
                    <StatusSection>
                        <StatusLine color="cyan">{session?.user.fullName || 'NO SESSION'}</StatusLine>
                        {DEV_MODE === 'true'
                            ? <StatusLine color="limegreen">DEV BUILD</StatusLine>
                            : <StatusLine color="text.secondary">IDS & ERIDS v{config.version}</StatusLine>}
                    </StatusSection>
                    {session && <StatusSection>
                        {activeConsol ? <>
                            <StatusLine color="gold">
                                {activeConsol.primarySector.radar.facilityId} - {activeConsol.primarySector.identifier}
                                <NavConsolidationDeleteButton id={activeConsol.id}/>
                            </StatusLine>
                            <StatusLine color="text.secondary">+{activeConsol.secondarySectors.length} SECTORS</StatusLine>
                        </> : <StatusLine color="red">NO CONSOL</StatusLine>}
                    </StatusSection>}
                    <StatusSection>
                        <DataStatus/>
                    </StatusSection>
                    {TRAINING_MODE && <StatusSection>
                        <StatusLine color="hotpink">TRAINING USE ONLY</StatusLine>
                    </StatusSection>}
                </Stack>
                <span style={{flexGrow: 1,}}></span>
                <AppPickerMenu/>
                {isStaff && <Link href="/admin" style={{color: 'inherit',}}>
                    <Button variant="contained" color="inherit" sx={{mr: 1,}}>ADMIN</Button>
                </Link>}
                <LoginButton />
            </Toolbar>
        </AppBar>
    );
}