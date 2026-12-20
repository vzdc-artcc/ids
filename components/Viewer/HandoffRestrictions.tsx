'use client';
import React, {useState} from 'react';
import {
    Autocomplete,
    Box,
    Button,
    ButtonGroup,
    Checkbox,
    FormControlLabel,
    Grid,
    List,
    ListItemButton,
    MenuItem,
    Stack,
    TextField,
    Typography
} from "@mui/material";
import FlightPlanSearch, {type FiledFlight} from "@/components/Restrictions/FlightPlanSearch";
import HandoffTimeline from "@/components/Restrictions/HandoffTimeline";
import {useFiledRoute} from "@/hooks/useFiledRoute";
import {useServerQuery} from "@/hooks/useServerQuery";
import {
    compareRoutes,
    findGroupDestinations,
    findHandoffPath,
    getPublishedRoutes,
    matchesPublishedRoute,
    type SopIndex
} from "@/lib/restrictions";
import type {SopAircraft, SectorConfig} from "@/types";

const CONFIGS: { value: SectorConfig, label: string }[] = [
    {value: 'full', label: 'All split'},
    {value: '3way', label: '3-way'},
    {value: '2way', label: '2-way'},
    {value: 'single', label: 'Combined'},
];

/** Shows the sectors and the restrictions of the ZDC SOP for a destination and a route. */
export default function HandoffRestrictions() {

    // Not from the server, but the browser only downloads it once someone opens this.
    const {data: sop, failed} = useServerQuery('sop', async () => (await import('@/lib/sop')).sop);

    return (
        <Box sx={{mx: 1,}}>
            <Typography variant="h6" gutterBottom>Handoff Restrictions</Typography>
            {failed && <Typography color="red">Could not load the SOP data. Refresh the page to try again.</Typography>}
            {!sop && !failed && <Typography variant="body2" color="text.secondary">Loading...</Typography>}
            {sop && <RestrictionSearch sop={sop}/>}
        </Box>
    );
}

function RestrictionSearch({sop}: { sop: SopIndex }) {

    const [destination, setDestination] = useState('');
    const [route, setRoute] = useState('');
    const [config, setConfig] = useState<SectorConfig>('full');
    const [showOptions, setShowOptions] = useState(false);
    const [aircraft, setAircraft] = useState<SopAircraft | ''>('');
    const [origin, setOrigin] = useState('');
    const [altitude, setAltitude] = useState('');
    const [loose, setLoose] = useState(false);
    const [pickedGroup, setPickedGroup] = useState('');

    const {route: filedRoute, loading: fixesLoading, failed: fixesFailed} = useFiledRoute(route);
    const options = {
        destination,
        route: filedRoute,
        config,
        aircraft: aircraft || undefined,
        origin,
        altitude: Number(altitude) || undefined,
        loose,
    };

    // An airport that the SOP does not name, like KTEB, gets the restrictions of its group, like "EWR SATS".
    const groups = findGroupDestinations(sop, options);
    const group = groups.length === 1 ? groups[0] : groups.find((label) => label === pickedGroup);
    const isPickingGroup = groups.length > 1 && !group;
    const sopDestination = group ?? destination;

    const publishedRoutes = compareRoutes(getPublishedRoutes(sop, sopDestination, aircraft || undefined));
    const path = findHandoffPath(sop, {...options, destination: sopDestination});

    const fillIn = (flight?: FiledFlight) => {
        setDestination(flight?.destination.toUpperCase() ?? '');
        setRoute(flight?.route.toUpperCase() ?? '');
        setAircraft(flight?.aircraft ?? '');
        setAltitude(flight?.altitude ? String(flight.altitude) : '');
        setOrigin('');
        setPickedGroup('');
        // The aircraft and altitude narrow down the restrictions, so they have to be in view.
        if (flight) setShowOptions(true);
    };

    const isEmpty = path.steps.length === 0 && path.conditional.length === 0;

    return (
        <Grid container spacing={2}>
            <Grid size={{xs: 12, md: 4,}}>
                <Stack spacing={1}>
                    <FlightPlanSearch onResult={fillIn}/>
                    <Autocomplete
                        freeSolo
                        disableClearable
                        size="small"
                        options={sop.destinations}
                        inputValue={destination}
                        onInputChange={(event, value) => {
                            if (!event) return;
                            setDestination(value.toUpperCase());
                            setPickedGroup('');
                        }}
                        renderInput={(params) => <TextField {...params} variant="filled" color="warning" label="Destination"
                                                            placeholder="Ex. KIAD"/>}
                    />
                    <TextField size="small" variant="filled" color="warning" label="Route" placeholder="Ex. DORRN CAVLR4"
                               autoComplete="off" value={route} onChange={(e) => setRoute(e.target.value.toUpperCase())}/>
                </Stack>
                <Button size="small" color="inherit" aria-expanded={showOptions} sx={{mt: 0.5,}}
                        onClick={() => setShowOptions(!showOptions)}>{showOptions ? 'Less' : 'More'} options</Button>
                {showOptions && <>
                    <Stack direction="row" spacing={1}>
                        <TextField select size="small" variant="filled" color="warning" label="Aircraft" value={aircraft}
                                   sx={{flex: 1, minWidth: 0,}}
                                   slotProps={{inputLabel: {shrink: true,}, select: {displayEmpty: true,},}}
                                   onChange={(e) => setAircraft(e.target.value as SopAircraft | '')}>
                            <MenuItem value="">Any</MenuItem>
                            <MenuItem value="jet">Jet</MenuItem>
                            <MenuItem value="tp">Turboprop</MenuItem>
                            <MenuItem value="pn">Piston</MenuItem>
                        </TextField>
                        <TextField size="small" variant="filled" color="warning" label="Arriving from" placeholder="Ex. 36 or ZTL"
                                   value={origin} sx={{flex: 1, minWidth: 0,}}
                                   onChange={(e) => setOrigin(e.target.value.toUpperCase())}/>
                        <TextField size="small" variant="filled" color="warning" label="Altitude (FL)" placeholder="Ex. 230"
                                   value={altitude} sx={{flex: 1, minWidth: 0,}}
                                   onChange={(e) => setAltitude(e.target.value.replace(/\D/g, ''))}/>
                    </Stack>
                    <FormControlLabel label="Loose route matching" slotProps={{typography: {fontSize: 13,}}}
                                      control={<Checkbox size="small" color="warning" checked={loose}
                                                         onChange={(e) => setLoose(e.target.checked)}/>}/>
                </>}
                {publishedRoutes.length > 0 && <>
                    <Typography fontSize={11} color="text.secondary" sx={{mt: 1, mb: 0.5,}}>PUBLISHED ROUTES</Typography>
                    <List disablePadding sx={{border: 1, borderColor: 'gray',}}>
                        {publishedRoutes.map((published) => (
                            <PublishedRoute key={published.route} tokens={published.tokens}
                                            selected={route.trim() !== '' && matchesPublishedRoute(published.route, filedRoute, loose)}
                                            onClick={() => setRoute(published.route)}/>
                        ))}
                    </List>
                </>}
            </Grid>
            {/* Stays in view while the list of routes scrolls. */}
            <Grid size={{xs: 12, md: 8,}} sx={{position: 'sticky', top: 8, alignSelf: 'flex-start',}}>
                <ButtonGroup size="small" variant="contained" disableElevation aria-label="Configuration">
                    {CONFIGS.map(({value, label}) => (
                        <Button key={value} color={value === config ? 'success' : 'inherit'} aria-pressed={value === config}
                                onClick={() => setConfig(value)}>{label}</Button>
                    ))}
                </ButtonGroup>
                {!destination.trim() || !route.trim() ? (
                    <Typography variant="body2" color="text.secondary" sx={{my: 2,}}>
                        Enter a {destination.trim() ? 'route' : 'destination and route'}.
                    </Typography>
                ) : fixesLoading ? (
                    // Without the fixes on the airways, restrictions could be missing.
                    <Typography variant="body2" color="text.secondary" sx={{my: 2,}}>Loading...</Typography>
                ) : <>
                    {fixesFailed && <Typography variant="body2" color="orange" sx={{mt: 1.5,}}>
                        Could not check the fixes along the airways. Restrictions that start partway along an airway may be missing.
                    </Typography>}
                    {groups.length > 0 && <GroupNotice airport={destination.trim()} groups={groups} group={group}
                                                       onPick={setPickedGroup}/>}
                    {isPickingGroup ? null : isEmpty
                        ? <Typography sx={{my: 2,}}>No published restrictions.</Typography>
                        : <HandoffTimeline sop={sop} config={config} path={path}/>}
                </>}
                <Typography color="red" variant="caption" component="p" sx={{mt: 2,}}>
                    This tool is provided for convenience only and does not replace knowledge of the SOP or the procedures in
                    it. Information may be out of date. The SOP is the official source of truth for all restrictions.
                    {' '}{sop.data.doc.id}, effective {sop.data.doc.effective}.
                </Typography>
            </Grid>
        </Grid>
    );
}

/** Says that the restrictions are those of a group of airports, or asks which group it is if the route fits several. */
function GroupNotice({airport, groups, group, onPick}: {
    airport: string,
    groups: string[],
    group?: string,
    onPick: (group: string) => void,
}) {
    if (groups.length === 1) {
        return (
            <Typography variant="body2" color="orange" sx={{mt: 1.5,}}>
                {airport} is not in the SOP. Showing the restrictions for <b>{group}</b>, which match the route.
            </Typography>
        );
    }

    return (
        <Box sx={{mt: 1.5,}}>
            <Typography variant="body2" color="orange" gutterBottom>
                {airport} is not in the SOP. The route matches the restrictions of {groups.length} destinations.
                {group ? ' Showing the ones for ' : ' Pick the one that '}{group ? <b>{group}</b> : `${airport} belongs to`}.
            </Typography>
            <ButtonGroup size="small" variant="contained" disableElevation aria-label="Destination in the SOP">
                {groups.map((label) => (
                    <Button key={label} color={label === group ? 'warning' : 'inherit'} aria-pressed={label === group}
                            onClick={() => onPick(label)}>{label}</Button>
                ))}
            </ButtonGroup>
        </Box>
    );
}

/** One line of the list. The STAR and what sets the route apart from similar ones stand out. */
function PublishedRoute({tokens, selected, onClick}: {
    tokens: { token: string, isDifferent: boolean }[],
    selected: boolean,
    onClick: () => void,
}) {
    return (
        <ListItemButton divider selected={selected} aria-pressed={selected} onClick={onClick} sx={{
            display: 'block',
            px: 1,
            py: 0.5,
            borderLeft: 4,
            borderLeftColor: selected ? 'success.main' : 'transparent',
            fontFamily: 'monospace',
            fontSize: 15,
            '&:last-child': {borderBottom: 0,},
            '&.Mui-selected, &.Mui-selected:hover': {backgroundColor: '#1b3a1d',},
        }}>
            {tokens.map(({token, isDifferent}, i) => {
                const color = token.endsWith('#') ? 'gold' : isDifferent ? 'lightgreen' : undefined;
                return (
                    <React.Fragment key={i}>
                        {i > 0 && ' '}
                        {color ? <Box component="b" color={color}>{token}</Box> : token}
                    </React.Fragment>
                );
            })}
        </ListItemButton>
    );
}
