'use client';
import React from 'react';
import {Stack, Typography} from "@mui/material";
import {useMetar} from "@/components/Providers/MetarProvider";
import {useTrainingMode} from "@/components/Providers/TrainingModeProvider";
import ViewerButton from "@/components/Viewer/ViewerButton";
import {useNow} from "@/hooks/useNow";
import {useViewer} from "@/hooks/useViewer";
import {getFlightCategory, getMetarColor, getMetarFlags} from "@/lib/metar";

/** One line about an airport above its charts: flight category, METAR, what stands out in it, and a link to the SOP. */
export default function RadarAirportSummary({icao, sopFacility}: {
    icao: string,
    /** The facility to open in the SOP viewer, if it has an SOP. */
    sopFacility?: string,
}) {

    const {hrefToLoad} = useViewer();
    const trainingMode = useTrainingMode();
    const metar = useMetar(icao, !trainingMode);
    const now = useNow(60 * 1000);

    const category = getFlightCategory(metar || '');
    const color = getMetarColor(metar || '');

    return (
        <Stack direction="row" flexWrap="wrap" alignItems="center" columnGap={1} rowGap={0.5} sx={{mx: 2, mt: 1,}}>
            {sopFacility &&
                <ViewerButton variant="contained" color="secondary" size="small" disableElevation
                              sx={{py: 0, minWidth: 0, borderRadius: 0,}}
                              href={hrefToLoad({viewer: 'sop', facility: sopFacility})}>SOP</ViewerButton>}
            {category &&
                <Typography component="span" variant="body2" fontWeight="bold"
                            sx={{px: 0.5, border: 1, borderColor: color, color,}}>{category}</Typography>}
            {now !== null && getMetarFlags(metar || '', now).map((flag) => (
                <Typography key={flag} component="span" variant="body2" fontWeight="bold"
                            sx={{px: 0.5, backgroundColor: '#ffa726', color: 'black',}}>{flag}</Typography>
            ))}
            {!trainingMode && <Typography component="span" fontSize={13} color={metar ? undefined : 'gray'}>
                {metar || (metar === undefined && icao.length === 4 ? 'Loading METAR...' : `No METAR for ${icao}.`)}
            </Typography>}
        </Stack>
    );
}
