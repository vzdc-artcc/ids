'use client';
import React, {createContext, useContext, useEffect, useState} from 'react';
import {useRouter} from "next/navigation";
import {socket} from "@/lib/socket";
import {addPushedAtis, applyFeed, AtisState} from "@/lib/vatsim";
import type {AtisUpdate, OisStatus, VatsimFeed, VnasFeed} from "@/types";

const ConnectedContext = createContext(false);
const AtisContext = createContext<AtisState>({pushed: {}});
const VnasFeedContext = createContext<VnasFeed | undefined>(undefined);
// Not part of the feed, because it changes much more often than the feed does.
const VnasCheckedAtContext = createContext<string | undefined>(undefined);
const OisStatusContext = createContext<OisStatus | undefined>(undefined);

/** Whether the websocket is currently connected. */
export const useRealtimeConnected = () => useContext(ConnectedContext);

/** The latest VATSIM data feed, or undefined until the first one arrives. */
export const useVatsimFeed = () => useContext(AtisContext).feed;

/** The VATSIM data feed, and the ATISs that vATIS sent to us directly. */
export const useAtisState = () => useContext(AtisContext);

/** The open positions in vNAS, or undefined until they first arrive. */
export const useVnasFeed = () => useContext(VnasFeedContext);

/** When vNAS last answered, even if nothing had changed. */
export const useVnasCheckedAt = () => useContext(VnasCheckedAtContext);

/** Whether OIS gives release times, or undefined while the websocket server hasn't said. */
export const useOisStatus = () => useContext(OisStatusContext);

/** An ATIS that the websocket server got from vATIS in the last minutes. */
type RecentAtis = { atis: AtisUpdate, receivedDuring?: string };

/** Owns the websocket connection and the VATSIM and vNAS data for the whole app. */
export default function RealtimeProvider({children}: { children: React.ReactNode }) {

    const router = useRouter();
    const [connected, setConnected] = useState(false);
    // Together, because every feed decides which of the pushed ATISs still count.
    const [atisState, setAtisState] = useState<AtisState>({pushed: {}});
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
        const handleFeed = (feed: VatsimFeed) => setAtisState((prev) => applyFeed(prev, feed));
        // Every airport has its own event, e.g. KDCA-atis.
        const handleAny = (event: string, atis: AtisUpdate) => {
            if (event.endsWith('-atis')) setAtisState((prev) => addPushedAtis(prev, event.slice(0, -'-atis'.length), atis));
        };
        // What vATIS sent before we connected.
        const handleRecentAtis = (recent: RecentAtis[]) => setAtisState((prev) => recent.reduce((state, {atis, receivedDuring}) =>
            addPushedAtis(state, atis.facility, atis, receivedDuring), prev));

        socket.on('connect', handleConnect);
        socket.on('disconnect', handleDisconnect);
        socket.onAny(handleAny);
        socket.on('recent-atis', handleRecentAtis);
        socket.on('vatsim-data', handleFeed);
        socket.on('vnas-data', setVnasFeed);
        socket.on('vnas-checked', setVnasCheckedAt);
        socket.on('ois-status', setOisStatus);
        // The server sends the latest feed as soon as we connect, so connect only after the listeners are attached.
        socket.connect();

        return () => {
            socket.off('connect', handleConnect);
            socket.off('disconnect', handleDisconnect);
            socket.offAny(handleAny);
            socket.off('recent-atis', handleRecentAtis);
            socket.off('vatsim-data', handleFeed);
            socket.off('vnas-data', setVnasFeed);
            socket.off('vnas-checked', setVnasCheckedAt);
            socket.off('ois-status', setOisStatus);
            socket.disconnect();
        };
    }, [router]);

    return (
        <ConnectedContext value={connected}>
            <AtisContext value={atisState}>
                <VnasFeedContext value={vnasFeed}>
                    <VnasCheckedAtContext value={vnasCheckedAt}>
                        <OisStatusContext value={oisStatus}>
                            {children}
                        </OisStatusContext>
                    </VnasCheckedAtContext>
                </VnasFeedContext>
            </AtisContext>
        </ConnectedContext>
    );
}
