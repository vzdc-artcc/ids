import React from 'react';
import {Box, Stack, Typography} from "@mui/material";
import SectorBox from "@/components/Restrictions/SectorBox";
import {getAssumingPosition, getCombinedSectors, type SopIndex} from "@/lib/restrictions";
import type {HandoffPath, PathHandoff, HandoffRestriction, PathStep, SectorConfig} from "@/types";

const restrictionSx = {fontFamily: 'monospace', fontSize: 18, fontWeight: 'bold', overflowWrap: 'anywhere', color: 'cyan',};

/** The path of an aircraft from sector to sector, with the restriction of every handoff. */
export default function HandoffTimeline({sop, config, path: {steps, conditional}}: {
    sop: SopIndex,
    config: SectorConfig,
    path: HandoffPath,
}) {
    return (
        <>
            {/* Small and on its own background, so it does not look like a part of the timeline. */}
            <Stack direction="row" alignItems="center" flexWrap="wrap" gap={0.75} aria-label="Path"
                   sx={{mt: 1.5, mb: 3, px: 1, py: 0.75, backgroundColor: '#1e1e1e',}}>
                {steps.map((step, i) => step.type === 'stop' ? (
                    <React.Fragment key={i}>
                        {steps[i - 1]?.type === 'handoff' && <Typography variant="body2" color="text.secondary">→</Typography>}
                        <SectorBoxes ids={step.positions} small/>
                    </React.Fragment>
                ) : step.type !== 'handoff' && (
                    <Typography key={i} variant="body2" color="text.secondary" sx={{mx: 1,}}>
                        {step.type === 'gap' ? '…' : 'OR'}
                    </Typography>
                ))}
            </Stack>
            {steps.map((step, i) => <Step key={i} step={step} sop={sop} config={config}/>)}
            {conditional.length > 0 && <Box sx={{mt: 2, p: 1, border: 1, borderColor: 'gray',}}>
                {conditional.map(({condition, from, to, restrictions}) => (
                    <Box key={`${condition} ${from} ${to}`} sx={{'& + &': {mt: 1,},}}>
                        <Typography variant="body2" fontWeight="bold" color="orange">{condition}</Typography>
                        <Typography variant="body2">
                            <SectorBox id={from} small/> → <SectorBox id={to} small/>
                        </Typography>
                        {restrictions.map((restriction) => <Restriction key={restriction.text} {...restriction}/>)}
                    </Box>
                ))}
            </Box>}
        </>
    );
}

function SectorBoxes({ids, small}: { ids: string[], small?: boolean }) {
    return ids.map((id, i) => (
        <React.Fragment key={id}>
            {i > 0 && <Typography variant="body2" color="text.secondary">or</Typography>}
            <SectorBox id={id} small={small}/>
        </React.Fragment>
    ));
}

function Step({step, sop, config}: { step: PathStep, sop: SopIndex, config: SectorConfig }) {
    switch (step.type) {
        case 'stop':
            return <Stop {...step} sop={sop} config={config}/>;
        case 'handoff':
            return (
                <Stack spacing={1} sx={{ml: 3, my: 0.5, pl: 2.5, py: 0.75, borderLeft: 3, borderColor: 'gray',}}>
                    {step.handoffs.map((handoff) => (
                        <Handoff key={handoff.from} {...handoff} showFrom={step.handoffs.length > 1}/>
                    ))}
                </Stack>
            );
        case 'gap':
            return (
                <Typography variant="body2" color="text.secondary"
                            sx={{ml: 3, my: 0.5, pl: 2.5, py: 1, borderLeft: '3px dotted gray',}}>
                    No published handoff
                </Typography>
            );
        case 'or':
            return <Typography variant="body2" color="text.secondary" sx={{my: 1.5,}}>OR</Typography>;
    }
}

function Stop({positions, arrival, sop, config}: {
    positions: string[],
    arrival: boolean,
    sop: SopIndex,
    config: SectorConfig,
}) {

    const combined = positions.length === 1 ? getCombinedSectors(sop, config, positions[0]) : [];
    const assumedBy = arrival && getAssumingPosition(sop, config, positions[0]);

    return (
        <Stack direction="row" alignItems="center" flexWrap="wrap" gap={1}>
            <SectorBoxes ids={positions}/>
            <Typography fontWeight="bold">{positions.map((id) => sop.names[id]).join(' or ')}</Typography>
            {combined.length > 0 && <Stack direction="row" flexWrap="wrap" gap={0.25}>
                {combined.map((id) => <SectorBox key={id} id={id} small/>)}
            </Stack>}
            {assumedBy && <Typography variant="body2" color="text.secondary">
                Unstaffed: <SectorBox id={assumedBy} small/>
            </Typography>}
        </Stack>
    );
}

function Handoff({from, traffic, samePosition, restrictions, showFrom}: PathHandoff & { showFrom: boolean }) {
    return (
        <div>
            {(showFrom || traffic) && <Typography variant="body2" color="text.secondary">
                {showFrom && <SectorBox id={from} small/>} {traffic && `${traffic} traffic`}
            </Typography>}
            {samePosition
                ? <Typography variant="body2" color="text.secondary">Same position</Typography>
                : restrictions.map((restriction) =>
                    <Restriction key={`${restriction.qualifier} ${restriction.text}`} {...restriction}/>)}
        </div>
    );
}

function Restriction({text, qualifier, descendVia}: HandoffRestriction) {
    return (
        <>
            <Typography sx={restrictionSx}>
                {text}
                {qualifier && <Typography component="span" variant="body2" color="gold" sx={{ml: 1.5,}}>{qualifier}</Typography>}
            </Typography>
            {descendVia.map(({via, bottom, joinBy, handoff}) => (
                <Typography key={via} variant="body2" color="text.secondary">
                    Bottom <b>{bottom}</b> · {joinBy} · {handoff}{descendVia.length > 1 && via && ` (${via})`}
                </Typography>
            ))}
        </>
    );
}
