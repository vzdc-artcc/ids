'use client';
import React, {createContext, useContext, useState, useSyncExternalStore} from 'react';
import {useSocketEvent} from "@/hooks/useSocketEvent";
import {createMessageStore, Message, MessageStore, NewMessage} from "@/lib/messageStore";
import {playSound} from "@/lib/sound";

const NO_MESSAGES: Message[] = [];
const noMessages = () => NO_MESSAGES;

// Only holds the store, which never changes: a new message renders the queue, not every panel that can add one.
const MessageStoreContext = createContext<MessageStore | undefined>(undefined);

const addTo = (store: MessageStore | undefined, messages: NewMessage[]) => {
    if (!store || messages.length === 0) return;

    store.add(messages);
    new Set(messages.map((message) => message.sound)).forEach((sound) => sound && playSound(sound));
}

/** Adds messages to the queue of the page. Does nothing on pages without a queue. */
export const useAddMessages = () => {
    const store = useContext(MessageStoreContext);
    return (messages: NewMessage[]) => addTo(store, messages);
}

/** The messages of the page, newest first, and the functions to acknowledge them. */
export const useMessages = () => {
    const store = useContext(MessageStoreContext);
    if (!store) {
        throw new Error('useMessages must be used inside a MessagesProvider');
    }

    return {
        messages: useSyncExternalStore(store.subscribe, store.getMessages, noMessages),
        acknowledge: store.acknowledge,
        acknowledgeAll: store.acknowledgeAll,
    };
}

/** Holds the message queue of a facility page, and adds the messages that TMU sends to the facility or the controller. */
export default function MessagesProvider({facility, cid, children}: {
    facility: string,
    cid: string,
    children: React.ReactNode,
}) {

    const [store] = useState(() => createMessageStore(`messages-${facility}-${cid}`));

    const handleTmuMessage = (text: string) => addTo(store, [{
        text: `TMU: ${text}`,
        priority: 'high',
        wrap: true,
        sound: 'new_message',
    }]);

    useSocketEvent(`msg-${facility}`, handleTmuMessage);
    useSocketEvent(`msg-${cid}`, handleTmuMessage);
    useSocketEvent('msg-*', handleTmuMessage);

    return (
        <MessageStoreContext value={store}>
            {children}
        </MessageStoreContext>
    );
}
