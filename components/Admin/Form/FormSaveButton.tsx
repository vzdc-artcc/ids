'use client';
import React from 'react';
import {Save} from "@mui/icons-material";
import {useFormStatus} from 'react-dom'
import {Button, ButtonProps} from "@mui/material";

export default function FormSaveButton({label = 'Save', size = 'large'}: { label?: string, size?: ButtonProps['size'] }) {

    const {pending} = useFormStatus();

    return (
        <Button type="submit" loading={pending} variant="contained" size={size} startIcon={<Save/>}>
            {label}
        </Button>
    );
}
