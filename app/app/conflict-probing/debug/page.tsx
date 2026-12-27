import React, {Suspense} from 'react';
import {Metadata} from "next";
import DebugWindow from "@/components/ConflictProbing/Debug/DebugWindow";

export const metadata: Metadata = {title: 'Conflict probe debug'};

export default function Page() {
    return <Suspense><DebugWindow/></Suspense>;
}
