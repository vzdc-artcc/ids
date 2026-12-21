'use client';
import React from 'react';
import {fetchAllFacilities, getSopLink} from "@/actions/facility";
import {Autocomplete, Card, CardContent, Divider, TextField} from "@mui/material";
import UrlViewer from "@/components/Viewer/UrlViewer";
import {useServerQuery} from "@/hooks/useServerQuery";
import {useViewer} from "@/hooks/useViewer";

export default function SopViewer({facility}: { facility?: string, }) {

    const {hrefToLoad, navigate} = useViewer();

    const {data: facilities = []} = useServerQuery('all-facilities', fetchAllFacilities);
    const {data: sopLink} = useServerQuery(`sop-${facility}`, () => getSopLink(facility || ''), {
        enabled: !!facility,
    });

    return (
        <>
            <Card sx={{mx: 1,}}>
                <CardContent>
                    <Autocomplete
                        size="small"
                        options={facilities}
                        getOptionLabel={(option) => option.id}
                        value={facilities.find(({id}) => id === facility) ?? null}
                        onChange={(event, newValue) => navigate(hrefToLoad({viewer: 'sop', facility: newValue?.id}))}
                        renderInput={(params) => <TextField {...params} label="Facility" variant="outlined"/>}
                    />
                </CardContent>
            </Card>
            <Divider sx={{my: 1,}}/>
            {sopLink && <UrlViewer url={sopLink}/>}
        </>
    );
}
