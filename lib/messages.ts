import type {Change} from "@/hooks/useOnChange";
import type {MessagePriority, NewMessage} from "@/lib/messageStore";

// Above this number, one line has the count instead.
const MAX_NOTICE_MESSAGES = 3;

/** For sectors with the status OPEN, CLOSED, or the name of the sector that they are consolidated to. */
export const describeSectorChanges = (changes: Change<string>[]): NewMessage[] => {
    // Sectors that were not shown before are not news, only a different selection.
    const changed = changes.filter(({from, to}) => from && to);
    if (changed.length === 0) return [];

    const sectors = changed.map(({key, to}) => to === 'OPEN' || to === 'CLOSED' ? `${key} ${to}` : `${key} -> ${to}`);
    return [{text: `RADAR ${sectors.join(', ')}`, priority: 'low'}];
}

type Notice = { message: string, expiresAt: Date | null };

/** For TMU notices by ID. New texts look like the messages of TMU, so that one sent as both shows once. */
export const describeNoticeChanges = (changes: Change<Notice>[]): NewMessage[] => {
    const published = changes.filter(({from, to}) => to && from?.message !== to.message);
    // Nobody has to act on a notice that ended before TMU cleared it.
    const removed = changes.filter(({from, to}) => from && !to && !(from.expiresAt && from.expiresAt.getTime() <= Date.now()));

    const describe = (texts: string[], label: string, priority: MessagePriority, summary: string): NewMessage[] =>
        texts.length > MAX_NOTICE_MESSAGES
            ? [{text: `${texts.length} ${summary}`, priority}]
            : texts.map((text) => ({text: `${label}: ${text}`, priority, wrap: true}));

    return [
        ...describe(published.map(({to}) => to!.message), 'TMU', 'medium', 'NEW TMU NOTICES'),
        ...describe(removed.map(({from}) => from!.message), 'TMU REMOVED', 'low', 'TMU NOTICES REMOVED'),
    ];
}
