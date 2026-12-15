'use client';
import React from 'react';
import {Box, Button, ButtonGroup, CircularProgress, Grid, Typography} from "@mui/material";
import {fetchCharts} from "@/actions/charts";
import {useServerQuery} from "@/hooks/useServerQuery";
import {useViewer} from "@/hooks/useViewer";
import {groupApproachesByRunway, groupCharts} from "@/lib/charts";

export default function AirportCharts({icao}: { icao: string, }) {

    const {data, failed} = useServerQuery(`charts-${icao}`, () => fetchCharts(icao));
    const {hrefToLoad, navigate} = useViewer();

    const {airport_data: airportData, atcData} = data || {};
    const charts = groupCharts(data?.charts);
    const chartsPerRunway = groupApproachesByRunway(charts['IAP'] || []);

    const navigateToChart = (url: string, name: string) => navigate(hrefToLoad({viewer: 'url', url, urlName: name}));

    return (
        <Box>
            {!data && !failed && <CircularProgress/>}
            {failed && <Typography color="red">Could not load charts.</Typography>}
            {(airportData || (atcData && atcData.FACILITY_TYPE?.includes("ATCT"))) &&
                <Grid container columns={4} spacing={2} sx={{mb: 2, mx: 1,}}>
                    <Grid size={2}>
                        <Typography variant="subtitle2">{airportData?.airport_name || atcData?.FACILITY_NAME} <span
                            style={{color: 'red',}}>{airportData?.is_military ? '(MILITARY)' : ''}</span></Typography>
                        <Typography
                            variant="caption">{airportData?.city || atcData?.CITY}, {airportData?.state_full || atcData?.STATE_CODE}, {airportData?.country || atcData?.COUNTRY_CODE}</Typography>
                        <br/>
                        <Typography variant="caption" color="gold"><b>ATTENDANCE: {!!atcData ?
                            (atcData.TWR_HRS === '24' ? 'CONTINUOUS' : ((atcData.TWR_HRS?.trim()?.length || 0) > 0 ? atcData.TWR_HRS : 'NO TOWER'))
                            : 'Could not fetch attendance data.'}</b> {atcData?.TWR_CALL ? <span
                            style={{color: 'lime',}}>({`${atcData.TWR_CALL}${atcData.TWR_CALL.endsWith("TOWER") ? '' : ' TOWER'}`})</span> : ''}
                        </Typography>
                    </Grid>
                    {atcData &&
                        <Grid size={1}>
                            <Typography variant="caption" fontSize={9} color="cyan">DEP
                                PRIMARY: {atcData.PRIMARY_DEP_RADIO_CALL} ({atcData.DEP_P_PROVIDER}{getProviderType(atcData.DEP_P_PROV_TYPE_CD)})</Typography>
                            <br/>
                            <Typography variant="caption" fontSize={9} color="cyan">APCH
                                PRIMARY: {atcData.PRIMARY_APCH_RADIO_CALL} ({atcData.APCH_P_PROVIDER}{getProviderType(atcData.APCH_P_PROV_TYPE_CD)})</Typography>
                            <br/>
                            <Typography variant="caption" fontSize={8}
                                        color="text.secondary">{atcData.CTL_PRVDING_HRS == '24' ? '' : atcData.CTL_PRVDING_HRS}</Typography>
                        </Grid>}
                    {atcData && atcData.SECONDARY_DEP_RADIO_CALL &&
                        <Grid size={1}>
                            <Typography variant="caption" fontSize={9}>DEP
                                SECONDARY: {atcData.SECONDARY_DEP_RADIO_CALL} ({atcData.DEP_S_PROVIDER}{getProviderType(atcData.DEP_S_PROV_TYPE_CD)})</Typography>
                            <br/>
                            <Typography variant="caption" fontSize={9}>APCH
                                SECONDARY: {atcData.SECONDARY_APCH_RADIO_CALL} ({atcData.APCH_S_PROVIDER}{getProviderType(atcData.APCH_S_PROV_TYPE_CD)})</Typography>
                            <br/>
                            <Typography variant="caption" fontSize={8}
                                        color="text.secondary">{atcData.SECONDARY_CTL_PRVDING_HRS == '24' ? '' : atcData.SECONDARY_CTL_PRVDING_HRS}</Typography>
                        </Grid>}
                </Grid>
            }
            <Grid container columns={4}>
                {Object.entries(charts).map(([code, charts]) => {
                    if (code === 'IAP') {
                        return (
                            <Grid key={icao + 'rwys'} size={4}>
                                <Grid container columns={5}>
                                    {Object.entries(chartsPerRunway).map(([runway, charts]) => (
                                        <Grid key={icao + runway} size={1} sx={{ border: 1, p: 1, textAlign: 'center', }}>
                                            <Typography color="hotpink" fontWeight="bold">{runway}</Typography>
                                            <ButtonGroup
                                                key={icao + 'charts' + code}
                                                variant="outlined"
                                                fullWidth
                                                orientation="vertical"
                                                size="small"
                                                color={getChartColor(code)}
                                            >
                                                {charts.map((chart) => (
                                                    <Button key={chart.url}
                                                            onClick={() => navigateToChart(chart.url, `${icao} / ${chart.name}`)}>{chart.name}</Button>
                                                ))}
                                            </ButtonGroup>
                                        </Grid>
                                    ))}
                                </Grid>
                            </Grid>
                        )
                    }
                    return (
                        <Grid key={icao + 'charts' + code} size={1} sx={{ borderLeft: 1, p: 1, textAlign: 'center', }}>
                            <ButtonGroup
                                variant="outlined"
                                size="small"
                                color={getChartColor(code)}
                                orientation="vertical"
                                fullWidth
                            >
                                {charts.map((chart) => (
                                    <Button key={chart.url}
                                            onClick={() => navigateToChart(chart.url, `${icao} / ${chart.name}`)}>{chart.name}</Button>
                                ))}
                            </ButtonGroup>
                        </Grid>
                    )
                })}
            </Grid>
        </Box>
    );

}

const getChartColor = (chartCode: string) => {
    switch (chartCode) {
        case 'APD':
            return 'info';
        case 'DP':
            return 'error';
        case 'STAR':
            return 'success';
        case 'IAP':
            return 'warning';
        case 'GEN':
            return 'secondary';
        default:
            return 'inherit';
    }
}

const getProviderType = (code: string | undefined) => {
    switch (code) {
        case 'A':
            return ' ATCT';
        case 'C':
            return ' ARTCC';
        case 'S':
            return ' SPECIAL';
        case 'T':
            return ' TRACON';
        default:
            return 'N/A';
    }
}
