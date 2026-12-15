'use client';
import React from 'react';
import {Button, ButtonProps} from "@mui/material";
import {useViewer} from "@/hooks/useViewer";

/** A link to a viewer URL that switches instantly, but can still be opened in a new tab. */
export default function ViewerButton({href, onNavigate, ...props}: Omit<ButtonProps, 'href' | 'onClick'> & {
    href: string,
    /** The URL to use when clicked, if it has to be different every time. */
    onNavigate?: () => string,
}) {

    const {navigate} = useViewer();

    const handleClick = (e: React.MouseEvent) => {
        if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        navigate(onNavigate?.() ?? href);
    };

    return <Button {...props} href={href} onClick={handleClick}/>;
}
