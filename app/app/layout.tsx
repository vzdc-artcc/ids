import React from 'react';
import MetarProvider from "@/components/Providers/MetarProvider";

export default function Layout({children}: { children: React.ReactNode }) {
    return (
        <MetarProvider>
            {children}
        </MetarProvider>
    );
}
