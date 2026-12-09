function parseSqlStatements(sqlText) {
    const lines = sqlText.replace(/\r\n/g, "\n").split("\n");
    let delimiter = ";";
    let buffer = "";
    const statements = [];

    for (const rawLine of lines) {
        const trimmed = rawLine.trim();

        if (!buffer.trim() && (trimmed === "" || trimmed.startsWith("--"))) {
            continue;
        }

        const delimMatch = trimmed.match(/^DELIMITER\s+(\S+)$/i);
        if (delimMatch) {
            delimiter = delimMatch[1];
            continue;
        }

        buffer += rawLine + "\n";

        while (true) {
            const idx = findDelimiterIndex(buffer, delimiter);
            if (idx === -1) break;
            const stmt = buffer.slice(0, idx).trim();
            buffer = buffer.slice(idx + delimiter.length);
            if (stmt) statements.push(stmt);
        }
    }

    const tail = buffer.trim();
    if (tail) statements.push(tail);
    return statements;
}

function findDelimiterIndex(text, delimiter) {
    let inSingle = false;
    let inDouble = false;
    let inLineComment = false;

    for (let i = 0; i < text.length; i++) {
        const ch = text[i];
        const next = text[i + 1];

        if (inLineComment) {
            if (ch === "\n") inLineComment = false;
            continue;
        }

        if (!inSingle && !inDouble && ch === "-" && next === "-") {
            inLineComment = true;
            i++;
            continue;
        }

        if (ch === "\\" && (inSingle || inDouble)) {
            i++;
            continue;
        }

        if (ch === "'" && !inDouble) {
            inSingle = !inSingle;
            continue;
        }

        if (ch === '"' && !inSingle) {
            inDouble = !inDouble;
            continue;
        }

        if (!inSingle && !inDouble && text.startsWith(delimiter, i)) {
            return i;
        }
    }

    return -1;
}

module.exports = { parseSqlStatements };
