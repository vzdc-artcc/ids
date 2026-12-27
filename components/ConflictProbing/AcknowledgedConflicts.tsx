import React from 'react';
import {Box, ButtonBase} from "@mui/material";
import {getTimeToConflict, TRAFFIC_COLOR} from "@/lib/conflicts";
import type {SetFocus} from "@/hooks/useConflictFocus";
import type {ConflictPair} from "@/lib/conflicts";

/** Hidden conflicts. A click shows one again. */
export default function AcknowledgedConflicts({pairs, onToggle, onFocus}: {
    pairs: ConflictPair[],
    onToggle: (pair: ConflictPair) => void,
    onFocus: SetFocus,
}) {
    return (
        <Box sx={{display: 'flex', flexWrap: 'wrap', gap: '3px', p: '3px',}}>
            {pairs.filter(({acknowledged}) => acknowledged).map((pair) => (
                <ButtonBase key={pair.key} onPointerEnter={() => onFocus([pair.key])} onPointerLeave={() => onFocus(undefined)}
                            onClick={() => {
                                onFocus(undefined);
                                onToggle(pair);
                            }}
                            title={`${pair.callsigns.join(' / ')} ${getTimeToConflict(pair)}: show again`}
                            sx={{
                                px: '4px',
                                border: `1px solid ${TRAFFIC_COLOR}`,
                                borderRadius: '3px',
                                color: TRAFFIC_COLOR,
                                fontSize: 9,
                                lineHeight: 1.4,
                            }}>✓ {pair.callsigns.join('/')}</ButtonBase>
            ))}
        </Box>
    );
}
