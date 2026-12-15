import React from 'react';
import {AppBar, Box, Button, Toolbar, Typography} from "@mui/material";
import Logo from "@/components/Navbar/Logo";
import LoginButton from "@/components/Navbar/LoginButton";
import AppPickerMenu from "@/components/AppPicker/AppPickerMenu";
import config from '@/package.json' with {type: 'json'};
import {getIsStaff, getSession} from "@/lib/session";
import Link from "next/link";
import type {Consolidation} from "@/types";
import NavConsolidationDeleteButton from "@/components/Navbar/NavConsolidationDeleteButton";
import RealtimeStatus from "@/components/Navbar/RealtimeStatus";
import Clock from "@/components/Navbar/Clock";
import VatsimStatus from "@/components/Navbar/VatsimStatus";

const {DEV_MODE} = process.env;
const TRAINING_MODE = process.env['TRAINING_MODE'] === 'true';

export default async function Navbar({activeConsol}: {activeConsol?: Consolidation | null}) {

    const session = await getSession();
    const isStaff = !!session && await getIsStaff(session.user.cid);

    return (
        <AppBar position="sticky" sx={{display: {xs: 'none', lg: 'block'}}}>
            <Toolbar>
                {session ? <Clock/> : <Logo/>}
                <Box sx={{ml: 4, p: 0.5, border: 1, borderColor: 'cyan',}}>
                    <Typography variant="subtitle1" color="cyan"
                                fontWeight="bold">{session?.user.fullName || 'NO SESSION'}</Typography>
                    {DEV_MODE === 'true' &&
                        <Typography variant="subtitle2" color="limegreen">Development Build</Typography>}
                    {DEV_MODE !== 'true' &&
                        <Typography variant="subtitle2">IDS & ERIDS v{config.version}</Typography>}
                </Box>
                <Box sx={{ml: 4, p: 0.5, border: 1, borderColor: 'gold',}}>
                    <Typography variant="subtitle1" color={activeConsol ? 'gold' : 'red'}
                                fontWeight="bold">{activeConsol ? `${activeConsol.primarySector.radar.facilityId} - ${activeConsol.primarySector.identifier}` : 'NO CONSOL'}</Typography>
                    <Typography
                        variant="subtitle2">{activeConsol ? `+${activeConsol.secondarySectors.length} Sectors` : ''}{activeConsol &&
                        <NavConsolidationDeleteButton id={activeConsol.id}/>}</Typography>
                </Box>
                <VatsimStatus />
                <RealtimeStatus/>
                {TRAINING_MODE && <Box sx={{ml: 4, p: 0.5, border: 1, borderColor: 'hotpink',}}>
                    <Typography variant="subtitle1" color="hotpink">TRAINING USE ONLY</Typography>
                </Box>}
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