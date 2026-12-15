// Lists such as local splits and NOTAMs are edited as text with one entry per line.

export const joinLines = (entries: string[]) => entries.join('\n');

export const splitLines = (text: string) => text.split('\n').filter((line) => line.trim() !== '');
