import {useState} from "react";
import type {ConflictPair} from "@/lib/conflicts";

/** Takes the keys of conflicts, or undefined for none. */
export type SetFocus = (keys: string[] | undefined) => void;

/** The conflicts that the user points at, on the map or in the list. Undefined for none. */
export function useConflictFocus(pairs: ConflictPair[]) {
    const [keys, setFocus] = useState<string[]>();
    const focused = pairs.filter(({key}) => keys?.includes(key));

    return {focused: focused.length > 0 ? focused : undefined, setFocus};
}
