'use client';
import React from 'react';
import {Autocomplete, TextField} from "@mui/material";

const ALL = 'ALL';

/** Picks facilities by ID. ALL selects every facility, and picking one while ALL is selected starts over with that one. */
export default function FacilityPicker({allIds, value, onChange, label, allowOther}: {
    allIds: string[],
    value: string[],
    onChange: (value: string[]) => void,
    label: string,
    /** Accept text that is not a facility, such as a CID. */
    allowOther?: boolean,
}) {

    const isAll = allIds.every((id) => value.includes(id));

    const handleChange = (picked: string[]) => {
        const ids = [...new Set(picked.map((id) => id.trim().toUpperCase()).filter((id) => id))];
        onChange(ids.includes(ALL) && !isAll ? allIds : ids.filter((id) => id !== ALL));
    }

    return (
        <Autocomplete
            multiple
            freeSolo={allowOther}
            autoHighlight
            disableClearable
            filterSelectedOptions
            size="small"
            limitTags={6}
            options={[ALL, ...allIds]}
            value={isAll ? [ALL] : value}
            onChange={(event, picked) => handleChange(picked)}
            renderInput={(params) => <TextField {...params} variant="standard" color="warning" label={label}/>}
            sx={{flex: 1, minWidth: 0,}}
        />
    );
}
