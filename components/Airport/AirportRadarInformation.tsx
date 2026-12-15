'use client';
import React from 'react';
import {Box, Grid, Typography} from "@mui/material";
import {getAirportRelatedConsolidations, SectorStatus} from "@/actions/airport-split";
import {Radar} from "@/generated/prisma/client";
import OnlineControllers from "@/components/Airport/OnlineControllers";
import {useVatsimFeed} from "@/components/Providers/RealtimeProvider";
import {useMessageOnChange} from "@/hooks/useMessageOnChange";
import {useServerQuery} from "@/hooks/useServerQuery";
import {useSocketEvent} from "@/hooks/useSocketEvent";
import {describeSectorChanges} from "@/lib/messages";
import {findControllers} from "@/lib/vatsim";

export default function AirportRadarInformation({icao, radars, initialSectors}: {
    icao: string,
    radars: Radar[],
    initialSectors: SectorStatus[] | null,
}) {

    const prefixes = radars.flatMap((radar) => radar.atcPrefixes);
    const controllers = findControllers(useVatsimFeed(), (c) =>
        c.facility > 4 && prefixes.some((prefix) => c.callsign.startsWith(prefix)));
    const {data: sectors, refresh} = useServerQuery(`radar-split-${icao}`, () => getAirportRelatedConsolidations(icao), {
        initialData: initialSectors,
    });

    useSocketEvent('radar-consolidation', refresh);

    useMessageOnChange(sectors ? Object.fromEntries(sectors.map(({sector, open, consolidatedTo}) =>
        [sector.identifier, open ? 'OPEN' : consolidatedTo?.identifier || 'CLOSED'])) : undefined, describeSectorChanges);

    return (
        <>
            <OnlineControllers title="RADAR ONLINE" controllers={controllers}/>
            <Grid size={2} sx={{border: 1, height: 250, overflow: 'auto',}}>
                <Typography variant="h6">RADAR SPLIT</Typography>
                {sectors === null && <Typography color="red">ERR: NO PRIM RADAR SET</Typography>}
                {sectors?.map(({sector, open, consolidatedTo}) => (
                    <Box key={sector.id} sx={{mb: 0.5,}}>
                        <Typography variant="caption">
                            <span style={{color: 'gold',}}>{sector.identifier}</span>
                            {' -> '}
                            <span style={{color: open ? 'lightgreen' : consolidatedTo ? 'cyan' : 'red'}}>
                                {open ? 'OPEN' : consolidatedTo?.identifier || 'CLOSED'}
                            </span>
                        </Typography>
                    </Box>
                ))}
            </Grid>
        </>
    );
}
