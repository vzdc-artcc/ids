'use client';
import React from 'react';
import {Button} from "@mui/material";
import {usePathname} from "next/navigation";
import {authClient} from "@/lib/authClient";

function LoginButton() {
    const pathname = usePathname();
    const session = authClient.useSession();

    if (session.data) {
        return (
            <Button variant="contained" color="inherit" onClick={() => authClient.signOut({
                fetchOptions: {
                    onSuccess: () => {
                        window.location.href = '/'
                    },
                },
            })}>
                Logout
            </Button>
        );
    } else {
        return (
            <Button variant="contained" color="inherit" onClick={() => authClient.signIn.oauth2({
                providerId: 'vatsim',
                callbackURL: pathname,
            })}>
                Login with VATSIM
            </Button>
        );
    }
}


export default LoginButton;