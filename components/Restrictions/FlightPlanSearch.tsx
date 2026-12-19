'use client';
import React, {useState, useTransition} from 'react';
import {IconButton, InputAdornment, TextField} from "@mui/material";
import {Search} from "@mui/icons-material";
import {toast} from "react-toastify";
import {getAircraftType} from "@/actions/aircraft";
import {useTrainingMode} from "@/components/Providers/TrainingModeProvider";
import {fetchFlightPlan, getSopAircraft, parseFiledAltitude} from "@/lib/flightPlan";
import type {SopAircraft} from "@/types";

export type FiledFlight = {
    destination: string,
    route: string,
    altitude?: number,
    aircraft?: SopAircraft,
}

/** Finds the flight plan of a callsign on VATSIM. */
export default function FlightPlanSearch({onResult}: {
    /** Undefined if there is no flight plan, so that the flight before it does not stay next to this callsign. */
    onResult: (flight?: FiledFlight) => void,
}) {

    const trainingMode = useTrainingMode();
    const [callsign, setCallsign] = useState('');
    // What was filed, or that there is nothing. Only for the callsign that is in the field.
    const [result, setResult] = useState<{ text: string, failed?: boolean }>();
    const [pending, startTransition] = useTransition();

    const search = () => {
        const query = callsign.trim();
        if (!query || pending) return;

        startTransition(async () => {
            try {
                const plan = await fetchFlightPlan(query);
                if (!plan) {
                    onResult(undefined);
                    setResult({text: `No flight plan for ${query}`, failed: true});
                    return;
                }
                // The restrictions also show without the type.
                const type = await getAircraftType(plan.aircraft_short).catch(() => null);
                const altitude = parseFiledAltitude(plan.altitude);

                onResult({
                    destination: plan.arrival,
                    route: plan.route,
                    altitude,
                    aircraft: getSopAircraft(type?.engines),
                });
                setResult({
                    text: [`${plan.departure} → ${plan.arrival}`, plan.aircraft_short, altitude && `FL${String(altitude).padStart(3, '0')}`]
                        .filter(Boolean).join(' · '),
                });
            } catch (error) {
                console.error('Error loading the flight plan:', error);
                onResult(undefined);
                toast.error('Could not load the flight plan from VATSIM.');
            }
        });
    };

    return (
        <TextField
            size="small"
            variant="filled"
            color="warning"
            label="Callsign"
            placeholder="Ex. DAL123"
            autoComplete="off"
            value={callsign}
            disabled={trainingMode}
            error={result?.failed}
            helperText={trainingMode ? 'DISABLED FOR TRAINING' : result?.text ?? 'Fills in the filed destination and route.'}
            slotProps={{
                input: {
                    readOnly: pending,
                    endAdornment: <InputAdornment position="end">
                        <IconButton size="small" onClick={search} loading={pending} disabled={trainingMode}
                                    aria-label="Find the flight plan"><Search/></IconButton>
                    </InputAdornment>,
                },
            }}
            onChange={(e) => {
                setCallsign(e.target.value.toUpperCase());
                setResult(undefined);
            }}
            onKeyDown={(e) => e.key === 'Enter' && search()}
        />
    );
}
