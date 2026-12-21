'use client';
import React, {useState} from 'react';
import {Button, ButtonProps} from "@mui/material";

/** A button that has to be clicked twice, for actions that cannot be undone. */
export default function ConfirmButton({onConfirm, children, ...props}: Omit<ButtonProps, 'onClick' | 'onBlur'> & {
    onConfirm: () => void,
}) {

    const [asking, setAsking] = useState(false);

    const handleClick = () => {
        setAsking(!asking);
        if (asking) onConfirm();
    }

    return (
        <Button size="small" color="inherit" {...props} {...(asking && {color: 'error', variant: 'contained'})}
                onClick={handleClick} onBlur={() => setAsking(false)}>
            {asking ? 'SURE?' : children}
        </Button>
    );
}
