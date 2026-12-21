import type {Change} from "@/hooks/useOnChange";
import type {MessagePriority, NewMessage} from "@/lib/messageStore";

// Above this number, one line has the count instead.
const MAX_NOTICE_MESSAGES = 3;

/** For the names of the radar positions that were open before, and that are open now. */
export const describePositionChanges = (before: string[] = [], now: string[] = []): NewMessage[] => {
    const changed = [
        ...now.filter((name) => !before.includes(name)).map((name) => `${name} OPEN`),
        ...before.filter((name) => !now.includes(name)).map((name) => `${name} CLOSED`),
    ];
    return changed.length > 0 ? [{text: `RADAR ${changed.join(', ')}`, priority: 'low'}] : [];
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
