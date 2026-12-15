'use client';
import {toast} from "react-toastify";
import {fetchTmuNotices} from "@/actions/tmu";
import {useServerQuery} from "@/hooks/useServerQuery";
import {useSocketEvent} from "@/hooks/useSocketEvent";
import {socket} from "@/lib/socket";
import type {TmuNoticeWithFacilities} from "@/types";

/** Saves a change of notices and tells the facilities about it. Returns false if it was not saved. */
export type SaveNotices = (change: () => Promise<{ errors?: { message: string }[] } | void>, facilityIds: string[]) => Promise<boolean>;

/** All TMU notices, for the TMU page. */
export function useTmuNotices(initialNotices: TmuNoticeWithFacilities[]) {
    const {data: notices = [], refresh} = useServerQuery('tmu-notices', fetchTmuNotices, {initialData: initialNotices});

    useSocketEvent('tmu-notices', refresh);

    const save: SaveNotices = async (change, facilityIds) => {
        try {
            const result = await change();
            if (result?.errors) {
                toast.error(result.errors.map(({message}) => message).join('. '));
                return false;
            }
            // One event for all facilities, because the server sends every event to every client.
            socket.emit('tmu-notices', [...new Set(facilityIds)]);
            return true;
        } catch (error) {
            console.error('Error saving TMU notices:', error);
            toast.error('The change was not saved. Try again.');
            return false;
        } finally {
            refresh();
        }
    }

    return {notices, save};
}
