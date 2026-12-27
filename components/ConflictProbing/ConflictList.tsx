import React from 'react';
import {Box, ButtonBase, Typography} from "@mui/material";
import ChangedMark from "@/components/ConflictProbing/ChangedMark";
import ConflictPicture from "@/components/ConflictProbing/ConflictPicture";
import StarRestriction from "@/components/ConflictProbing/StarRestriction";
import type {SetFocus} from "@/hooks/useConflictFocus";
import {canAcknowledge, getAcknowledgeText} from "@/lib/acknowledgments";
import {
    getAltitudeText,
    getConflictColor,
    getConflictGroups,
    getPairCrossing,
    getTimeToConflict,
    isOnHeading,
    OTHER_COLOR
} from "@/lib/conflicts";
import type {ConflictPair} from "@/lib/conflicts";

/** The most urgent first, with those of one aircraft together. A click acknowledges one. */
export default function ConflictList({pairs, onToggle, focused = [], onFocus, small}: {
    pairs: ConflictPair[],
    onToggle: (pair: ConflictPair) => void,
    focused?: ConflictPair[],
    onFocus: SetFocus,
    /** For the small map. */
    small?: boolean,
}) {
    const getFocusProps = (group: ConflictPair[]) => ({
        onPointerEnter: () => onFocus(group.map(({key}) => key)),
        onPointerLeave: () => onFocus(undefined),
    });

    return getConflictGroups(pairs).map(({key, hub, pairs: group}) => (
        <Box key={key} sx={{borderLeft: `3px solid ${getConflictColor(group[0])}`, borderBottom: '1px solid #333',}}>
            {hub && <Box {...getFocusProps(group)} title={`${hub.callsign}: ${group.length} conflicts`}
                         sx={{
                             pl: small ? '3px' : '6px',
                             pt: small ? '2px' : '4px',
                             fontFamily: 'monospace',
                             fontSize: small ? 10 : 13,
                             fontWeight: 'bold',
                             lineHeight: 1.3,
                             color: OTHER_COLOR,
                         }}>{hub.callsign} {getAltitudeText(hub)}</Box>}
            {group.map((pair) => (
                <Box key={pair.key} {...getFocusProps([pair])} title={getAcknowledgeText(pair)}
                     sx={{bgcolor: focused.includes(pair) ? '#ffffff1a' : undefined,}}>
                    <Row pair={pair} hub={hub?.callsign} small={small} onClick={() => {
                        // It moves away from the pointer.
                        onFocus(undefined);
                        onToggle(pair);
                    }}/>
                </Box>
            ))}
        </Box>
    ));
}

function Row({pair, hub, small, onClick}: { pair: ConflictPair, hub?: string, small?: boolean, onClick: () => void }) {
    const color = getConflictColor(pair);
    const star = getPairCrossing(pair);
    const size = small ? {width: 78, height: hub ? 18 : 24, fontSize: 9} : {width: 230, height: hub ? 24 : 32, fontSize: 11};

    return (
        <ButtonBase disabled={!canAcknowledge(pair)} onClick={onClick}
                    sx={{display: 'flex', justifyContent: 'flex-start', width: '100%', py: hub ? '2px' : small ? '3px' : '4px',}}>
            <ConflictPicture pair={pair} hub={hub} showAltitudes={!small} {...size}/>
            <Box sx={{flexGrow: 1, pr: small ? '3px' : 1, textAlign: 'right', color, lineHeight: 1.1,}}>
                <Typography component="div" sx={{fontSize: small ? 12 : 14, fontWeight: 'bold', lineHeight: 1.1,}}>
                    {pair.change && <ChangedMark/>}{getTimeToConflict(pair)}
                </Typography>
                <Box sx={{fontSize: small ? 9 : 11, whiteSpace: 'nowrap',}}>
                    {star
                        ? <>{small ? '▲' : `${star.star} ${star.crossing.name} `}<StarRestriction crossing={star.crossing} short={small}/></>
                        : isOnHeading(pair) && 'HDG'}
                </Box>
            </Box>
        </ButtonBase>
    );
}
