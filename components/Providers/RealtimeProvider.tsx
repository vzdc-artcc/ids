'use client';
import React, {createContext, useContext, useEffect, useState} from 'react';
import {useRouter} from "next/navigation";
import {socket} from "@/lib/socket";
import type {OisStatus, VatsimFeed, VnasFeed} from "@/types";

const ConnectedContext = createContext(false);
const VatsimFeedContext = createContext<VatsimFeed | undefined>(undefined);
const VnasFeedContext = createContext<VnasFeed | undefined>(undefined);
// Not part of the feed, because it changes much more often than the feed does.
const VnasCheckedAtContext = createContext<string | undefined>(undefined);
const OisStatusContext = createContext<OisStatus | undefined>(undefined);

/** Whether the websocket is currently connected. */
export const useRealtimeConnected = () => useContext(ConnectedContext);

/** The latest VATSIM data feed, or undefined until the first one arrives. */
export const useVatsimFeed = () => useContext(VatsimFeedContext);

/** The open positions in vNAS, or undefined until they first arrive. */
export const useVnasFeed = () => useContext(VnasFeedContext);

/** When vNAS last answered, even if nothing had changed. */
export const useVnasCheckedAt = () => useContext(VnasCheckedAtContext);

/** Whether OIS gives release times, or undefined while the websocket server hasn't said. */
export const useOisStatus = () => useContext(OisStatusContext);

/** Owns the websocket connection and the VATSIM and vNAS data for the whole app. */
export default function RealtimeProvider({children}: { children: React.ReactNode }) {

    const router = useRouter();
    const [connected, setConnected] = useState(false);
    const [feed, setFeed] = useState<VatsimFeed>();
    const [vnasFeed, setVnasFeed] = useState<VnasFeed>();
    const [vnasCheckedAt, setVnasCheckedAt] = useState<string>();
    const [oisStatus, setOisStatus] = useState<OisStatus>();

    useEffect(() => {
        let hasConnectedBefore = false;

        const handleConnect = () => {
            setConnected(true);
            // Events sent while we were disconnected are lost, so reload everything the server rendered.
            if (hasConnectedBefore) router.refresh();
            hasConnectedBefore = true;
        };
        const handleDisconnect = () => setConnected(false);

        socket.on('connect', handleConnect);
        socket.on('disconnect', handleDisconnect);
        socket.on('vatsim-data', setFeed);
        socket.on('vnas-data', setVnasFeed);
        socket.on('vnas-checked', setVnasCheckedAt);
        socket.on('ois-status', setOisStatus);
        // The server sends the latest feed as soon as we connect, so connect only after the listeners are attached.
        socket.connect();

        return () => {
            socket.off('connect', handleConnect);
            socket.off('disconnect', handleDisconnect);
            socket.off('vatsim-data', setFeed);
            socket.off('vnas-data', setVnasFeed);
            socket.off('vnas-checked', setVnasCheckedAt);
            socket.off('ois-status', setOisStatus);
            socket.disconnect();
        };
    }, [router]);

    return (
        <ConnectedContext value={connected}>
            <VatsimFeedContext value={feed}>
                <VnasFeedContext value={vnasFeed}>
                    <VnasCheckedAtContext value={vnasCheckedAt}>
                        <OisStatusContext value={oisStatus}>
                            {children}
                        </OisStatusContext>
                    </VnasCheckedAtContext>
                </VnasFeedContext>
            </VatsimFeedContext>
        </ConnectedContext>
    );
}
