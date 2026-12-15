import type {Change} from "@/hooks/useMessageOnChange";
import type {NewMessage} from "@/lib/messageStore";

/** For sectors with the status OPEN, CLOSED, or the name of the sector that they are consolidated to. */
export const describeSectorChanges = (changes: Change<string>[]): NewMessage[] => {
    // Sectors that were not shown before are not news, only a different selection.
    const changed = changes.filter(({from, to}) => from && to);
    if (changed.length === 0) return [];

    const sectors = changed.map(({key, to}) => to === 'OPEN' || to === 'CLOSED' ? `${key} ${to}` : `${key} -> ${to}`);
    return [{text: `RADAR ${sectors.join(', ')}`, priority: 'low'}];
}
