import type {Sound} from "@/lib/sound";

const MAX_MESSAGES = 100;
const KEEP_ACKNOWLEDGED_MS = 2 * 60 * 60 * 1000;

export type MessagePriority = 'high' | 'medium' | 'low';

export type NewMessage = {
    text: string,
    priority: MessagePriority,
    /** Show all of the text until it is acknowledged, instead of cutting it off after one line. */
    wrap?: boolean,
    sound?: Sound,
}

export type Message = NewMessage & {
    id: string,
    time: number,
    acknowledged: boolean,
}

/** Drops old acknowledged messages, then the oldest ones past the limit, starting with those that were acknowledged. */
const trim = (messages: Message[], now: number) => {
    const kept = messages.filter((m) => !m.acknowledged || now - m.time < KEEP_ACKNOWLEDGED_MS);

    while (kept.length > MAX_MESSAGES) {
        const oldestAcknowledged = kept.findLastIndex((m) => m.acknowledged);
        kept.splice(oldestAcknowledged >= 0 ? oldestAcknowledged : kept.length - 1, 1);
    }

    return kept;
}

/** The messages of one facility, newest first. They are saved in the tab, so they survive a reload. */
export const createMessageStore = (storageKey: string) => {
    const listeners = new Set<() => void>();
    let messages: Message[] | undefined;
    let nextId = 0;

    // Loaded on first use, because the store is also created on the server.
    const getMessages = () => {
        if (!messages) {
            try {
                messages = trim(JSON.parse(sessionStorage.getItem(storageKey) || '[]'), Date.now());
            } catch {
                messages = [];
            }
        }
        return messages;
    };

    const update = (updated: Message[]) => {
        messages = updated;
        try {
            sessionStorage.setItem(storageKey, JSON.stringify(updated));
        } catch (error) {
            console.warn('Could not save messages:', error);
        }
        listeners.forEach((listener) => listener());
    };

    return {
        getMessages,
        subscribe: (listener: () => void) => {
            listeners.add(listener);
            return () => {
                listeners.delete(listener);
            };
        },
        /** A message replaces an identical one that nobody acknowledged yet, instead of showing it twice. */
        add: (added: NewMessage[]) => {
            const time = Date.now();
            const isRepeated = (m: Message) => !m.acknowledged && added.some(({text}) => text === m.text);
            update(trim([
                ...added.map((message) => ({...message, id: `${time}-${nextId++}`, time, acknowledged: false})),
                ...getMessages().filter((m) => !isRepeated(m)),
            ], time));
        },
        acknowledge: (id: string) => update(getMessages().map((m) => m.id === id ? {...m, acknowledged: true} : m)),
        acknowledgeAll: () => update(getMessages().map((m) => ({...m, acknowledged: true}))),
    };
}

export type MessageStore = ReturnType<typeof createMessageStore>;
