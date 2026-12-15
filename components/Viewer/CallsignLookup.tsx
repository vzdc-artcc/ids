'use client';
import React, {useEffect, useState} from 'react';
import {getCallsign} from "@/actions/callsign";
import {Box, Divider, TextField, Typography} from "@mui/material";
import {useServerQuery} from "@/hooks/useServerQuery";

const DEBOUNCE_MS = 200;

export default function CallsignLookup() {

    const [callsign, setCallsign] = useState<string>('');
    const [query, setQuery] = useState<string>('');
    // Null means that the callsign does not exist, undefined that it is still loading.
    const {data: result} = useServerQuery(`callsign-${query}`, async () => await getCallsign(query) ?? null, {
        enabled: query.length > 0,
    });

    useEffect(() => {
        const timeoutId = setTimeout(() => setQuery(callsign.trim()), DEBOUNCE_MS);
        return () => clearTimeout(timeoutId);
    }, [callsign]);

    return (
        <Box sx={{mx: 1,}}>
            <Typography variant="h6" gutterBottom>Callsign Lookup</Typography>
            <TextField size="small" variant="filled" label="ICAO Code" fullWidth value={callsign}
                       onChange={(e) => setCallsign(e.target.value)}/>
            <Divider sx={{my: 1,}}/>
            {result &&
                <Typography><b>ICAO: </b>{query.toUpperCase()}<br/><span
                    style={{color: 'limegreen'}}><b>TELEPHONY: </b>&#34;{result.telephony}&#34;</span><br/><b>NAME: </b>{result.companyName}<br/><b>COUNTRY: </b>{result.country}<br/>{result.isVirtual ?
                    <span style={{color: 'red'}}><b>VIRTUAL AIRLINE</b></span> : <></>}</Typography>
            }
            {result === null &&
                <Box>
                    <Typography variant="caption">Callsign &#39;{query}&#39; does not exist in our
                        database.</Typography>
                    <br/>
                    <Typography variant="caption">Message the web team if you want this callsign added to the database
                        along with any information about it.</Typography>
                </Box>
            }
        </Box>
    );
}
