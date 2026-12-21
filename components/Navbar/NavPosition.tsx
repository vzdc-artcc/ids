'use client';
import React from 'react';
import {useVnasFeed} from "@/components/Providers/RealtimeProvider";
import {StatusLine} from "@/components/Navbar/StatusSection";
import {useNow} from "@/hooks/useNow";
import {formatFrequency} from "@/lib/vnas";

const formatDuration = (ms: number) => {
    const minutes = Math.max(0, Math.floor(ms / 60_000));
    return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}`;
}

/** The position that the controller is logged in to, and for how long (hours and minutes). */
export default function NavPosition({cid}: { cid: string }) {

    const feed = useVnasFeed();
    const now = useNow(60_000);
    const positions = feed?.positions.filter((position) => position.cid === cid) ?? [];
    const main = positions.find((position) => !position.coveredBy) ?? positions[0];

    if (!main) {
        return <StatusLine color="text.secondary">{feed ? 'NOT ONLINE' : 'NO POSITION DATA'}</StatusLine>;
    }

    const others = positions.length - 1;

    return (
        <>
            <StatusLine color="gold">{main.facilityId} - {main.name}</StatusLine>
            <StatusLine color="text.secondary">
                {formatFrequency(main)}
                {now !== null && <span>{formatDuration(now - new Date(main.loginTime).getTime())} ONLINE</span>}
                {others > 0 && <span>+{others} POS</span>}
            </StatusLine>
        </>
    );
}
