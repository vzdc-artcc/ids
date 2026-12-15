'use client';
import {usePathname, useSearchParams} from "next/navigation";

export const VIEWER_SLOTS = ['1', '2', '3', '4'];

const SLOT_PARAMS = ['viewer', 'facility', 'url', 'urlName', 'startAirport'] as const;

export type SlotParams = Partial<Record<typeof SLOT_PARAMS[number], string>>;

/**
 * Viewer state lives in the URL. The server never reads it, so it is changed with the History API:
 * useSearchParams() still updates, but the page is not rendered again on the server.
 */
export function useViewer() {
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const activeSlot = searchParams.get('tv') || '1';

    const buildHref = (update: (params: URLSearchParams) => void) => {
        const params = new URLSearchParams(searchParams.toString());
        update(params);
        params.set('tv', params.get('tv') || '1');
        return `${pathname}?${params.toString()}`;
    };

    return {
        activeSlot,
        getSlot: (slot: string): SlotParams => Object.fromEntries(
            SLOT_PARAMS.map((name) => [name, searchParams.get(`${name}${slot}`) || undefined])
        ),
        hrefToSelect: (slot: string) => buildHref((params) => params.set('tv', slot)),
        /** Replaces the contents of the active slot. Pass no parameters to clear it. */
        hrefToLoad: (slotParams: SlotParams) => buildHref((params) => {
            for (const name of SLOT_PARAMS) {
                const value = slotParams[name];
                if (value) {
                    params.set(`${name}${activeSlot}`, value);
                } else {
                    params.delete(`${name}${activeSlot}`);
                }
            }
        }),
        navigate: (href: string) => window.history.pushState(null, '', href),
    };
}
