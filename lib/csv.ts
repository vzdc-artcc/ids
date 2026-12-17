/** The fields of one line of a CSV file. Quoted fields can contain commas. */
export const parseCSVLine = (line: string): string[] => {
    const result: string[] = [];
    let current = '';
    let inQuotes = false;

    for (let i = 0; i < line.length; i++) {
        const char = line[i];
        const nextChar = line[i + 1];

        if (char === '"') {
            if (inQuotes && nextChar === '"') {
                // Escaped quote: ""
                current += '"';
                i++; // Skip next quote
            } else {
                // Toggle quote state
                inQuotes = !inQuotes;
            }
        } else if (char === ',' && !inQuotes) {
            // Comma outside quotes: field separator
            result.push(current.trim());
            current = '';
        } else {
            current += char;
        }
    }

    // Add final field
    result.push(current.trim());

    return result;
}
