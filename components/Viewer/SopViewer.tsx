'use client';
import React, {useState} from 'react';
import {fetchAllFacilities, getSopLink} from "@/actions/facility";
import {Autocomplete, Card, CardContent, Divider, TextField} from "@mui/material";
import UrlViewer from "@/components/Viewer/UrlViewer";
import {useServerQuery} from "@/hooks/useServerQuery";

export default function SopViewer({defaultFacility}: { defaultFacility?: string, }) {

    // Undefined until the controller picks a facility, null when they clear the field.
    const [pickedId, setPickedId] = useState<string | null>();
    const selectedId = pickedId === undefined ? defaultFacility : pickedId;

    const {data: facilities = []} = useServerQuery('all-facilities', fetchAllFacilities);
    const {data: sopLink} = useServerQuery(`sop-${selectedId}`, () => getSopLink(selectedId || ''), {
        enabled: !!selectedId,
    });

    return (
        <>
            <Card sx={{mx: 1,}}>
                <CardContent>
                    <Autocomplete
                        size="small"
                        options={facilities}
                        getOptionLabel={(option) => option.id}
                        value={facilities.find((facility) => facility.id === selectedId) ?? null}
                        onChange={(event, newValue) => setPickedId(newValue?.id ?? null)}
                        renderInput={(params) => <TextField {...params} label="Facility" variant="outlined"/>}
                    />
                </CardContent>
            </Card>
            <Divider sx={{my: 1,}}/>
            {sopLink && <UrlViewer url={sopLink}/>}
        </>
    );
}
