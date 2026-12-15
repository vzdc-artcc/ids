'use client';
import {useAddMessages} from "@/components/Providers/MessagesProvider";
import {Change, useOnChange} from "@/hooks/useOnChange";
import type {NewMessage} from "@/lib/messageStore";

/** Adds messages to the queue when the displayed values change. See useOnChange for what counts as a change. */
export function useMessageOnChange<T>(values: Record<string, T> | undefined, describe: (changes: Change<T>[]) => NewMessage[]) {
    const addMessages = useAddMessages();

    useOnChange(values, (changes) => addMessages(describe(changes)));
}
