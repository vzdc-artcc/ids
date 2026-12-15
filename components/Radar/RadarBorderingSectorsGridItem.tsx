'use client';
import React from 'react';
import {Button, CircularProgress, Grid, Typography} from "@mui/material";
import {Refresh} from "@mui/icons-material";
import {BorderingSector, fetchBorderingSectors} from "@/actions/borderingSectors";
import {Radar} from "@/generated/prisma/client";
import {useMessageOnChange} from "@/hooks/useMessageOnChange";
import {useServerQuery} from "@/hooks/useServerQuery";
import {useSocketEvent} from "@/hooks/useSocketEvent";
import {describeSectorChanges} from "@/lib/messages";
import type {RadarSectorWithRadar} from "@/types";

interface SectorWithBordering {
    primarySector: RadarSectorWithRadar;
    borderingSectors: BorderingSector[];
}

export default function RadarBorderingSectorsGridItem({userId, radar, initialSectors}: {
    userId: string,
    radar: Radar,
    initialSectors: BorderingSector[] | null,
}) {

    const {data: borderingSectors, refresh} = useServerQuery(`bordering-${userId}-${radar.id}`, () => fetchBorderingSectors(userId, radar.id), {
        initialData: initialSectors,
    });

    useSocketEvent('radar-consolidation', refresh);

    const getSectorName = (sector: RadarSectorWithRadar) =>
        sector.radarId === radar.id ? sector.identifier : `${sector.radar.facilityId} ${sector.identifier}`;

    useMessageOnChange(borderingSectors ? Object.fromEntries(borderingSectors.map(({sector, status, consolidatedTo}) =>
        [getSectorName(sector), status === 'open' ? 'OPEN' : consolidatedTo ? getSectorName(consolidatedTo) : 'CLOSED'])) : undefined, describeSectorChanges);

    const onlineSectorsOpen = borderingSectors?.filter((sector) => sector.status === "open");
    const onlineSectorsConsolidated = borderingSectors?.filter((sector) => sector.status === "consolidated").map((sector) => sector.consolidatedTo);

    const openSectors = [...(onlineSectorsOpen?.map((sector) => sector.sector) || []), ...(onlineSectorsConsolidated || [])].filter((sector, index, self) =>
            index === self.findIndex((t) => (
                t?.id === sector?.id
            ))
    );

    const sectorsBordering: SectorWithBordering[] = [];

    for (const sector of openSectors) {
        if (!sector) continue;
        const bordering = borderingSectors?.filter((borderingSector) => borderingSector.consolidatedTo?.id === sector?.id) || [];
        sectorsBordering.push({primarySector: sector, borderingSectors: bordering});
    }

    return (
        <Grid size={3} height={350} sx={{border: 1, overflowY: 'auto' }}>
            {/*<Typography variant="h6">BORDERING SECTORS</Typography>*/}
            <Button variant="outlined" color="info" size="small" onClick={() => {
                window.location.reload();
            }} sx={{ width: '100%', fontSize: 10, }} startIcon={<Refresh />}>Refresh METARs/ATIS?</Button>
            <Grid container columns={3}>
                {borderingSectors === null &&
                    <Typography>You have no bordering sectors. Please define a radar consolidation to tell the system
                        what sectors you own and are logged on as.  If you have already done this, then make sure the current I.D.S you are on matches the facility that your primary sector is in. (Ex. PCT (OJAAY) must be in the PCT I.D.S)</Typography>}
                <Grid size={2}>
                    <Grid container columns={2}>
                {sectorsBordering.map((sectorWithBordering) => (
                    <Grid key={sectorWithBordering.primarySector.id} size={1} sx={{border: 1,}}>
                        <Typography
                            sx={{mb: -1,}}
                            fontSize={16}
                            color="gold">{sectorWithBordering.primarySector.radarId !== radar.id ? `${sectorWithBordering.primarySector.radar.identifier} - ${sectorWithBordering.primarySector.identifier}` : sectorWithBordering.primarySector.identifier}</Typography>
                        <Typography variant="subtitle2"
                                    color="lightgreen">{sectorWithBordering.primarySector.frequency}</Typography>
                        {sectorWithBordering.borderingSectors.map((sector) => (
                            <Typography key={sector.sector.id}
                                        variant="body2">{`${sector.sector.radarId !== radar.id ? `${sector.sector.radar.facilityId} - ` : ''} ${sector.sector.identifier}`}</Typography>
                        ))}
                        </Grid>
                    ))}
                    </Grid>
                </Grid>
                {borderingSectors && <Grid size={1} sx={{border: 1,}}>
                    <Typography sx={{mb: -1,}}
                                fontSize={16} color="red">CLOSED</Typography>
                    {borderingSectors?.filter((sector) => sector.status === "closed").length === 0 &&
                        <Typography variant="body2">N/A</Typography>}
                    {borderingSectors?.filter((sector) => sector.status === "closed").map((sector) => (
                        <Typography key={sector.sector.id}
                                    variant="body2">{`${sector.sector.radarId !== radar.id ? `${sector.sector.radar.facilityId} - ` : ''} ${sector.sector.identifier}`}</Typography>
                    ))}
                </Grid>}
            </Grid>
            {borderingSectors === undefined && <CircularProgress/>}
        </Grid>
    );
}
