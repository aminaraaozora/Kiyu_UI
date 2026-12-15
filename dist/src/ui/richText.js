/** `<:name:id>` or `<a:name:id>` — the only Discord markup that carries artwork. */ const CUSTOM = /<(a?):([a-zA-Z0-9_~]+):(\d+)>/g;
/**
 * Split text into drawable runs. Role names and bios may mix plain text with custom emoji,
 * and those emoji have to be drawn as images to look like they do in Discord.
 */ export function splitRich(text) {
    const runs = [];
    let cursor = 0;
    for (const match of text.matchAll(CUSTOM)){
        const at = match.index ?? 0;
        if (at > cursor) runs.push({
            kind: 'text',
            value: text.slice(cursor, at)
        });
        runs.push({
            kind: 'emoji',
            animated: match[1] === 'a',
            name: match[2] ?? '',
            id: match[3] ?? ''
        });
        cursor = at + match[0].length;
    }
    if (cursor < text.length) runs.push({
        kind: 'text',
        value: text.slice(cursor)
    });
    return runs;
}
/** Custom emoji ids a set of runs needs, so the caller can fetch them in parallel. */ export function richEmojiIds(runs) {
    return [
        ...new Set(runs.flatMap((run)=>run.kind === 'emoji' ? [
                run.id
            ] : []))
    ];
}
function emojiSize(size) {
    return Math.round(size * 1.15);
}
export function measureRich(ctx, runs, images, size) {
    let width = 0;
    for (const run of runs){
        if (run.kind === 'emoji') {
            width += images.has(run.id) ? emojiSize(size) + 2 : 0;
        } else {
            width += ctx.measureText(run.value).width;
        }
    }
    return width;
}
/**
 * Draw the runs at `x` and return the pen position. Missing emoji are skipped rather than
 * drawn as a gap: the text still reads correctly when a download failed.
 */ export function drawRich(ctx, runs, images, x, y, size) {
    let pen = x;
    for (const run of runs){
        if (run.kind === 'text') {
            ctx.fillText(run.value, pen, y);
            pen += ctx.measureText(run.value).width;
            continue;
        }
        const image = images.get(run.id);
        if (!image) continue;
        const box = emojiSize(size);
        ctx.drawImage(image, pen, y - box * 0.78, box, box);
        pen += box + 2;
    }
    return pen;
}
/** Cut runs to `maxWidth`, ending the last text run with an ellipsis. */ export function truncateRich(ctx, runs, images, maxWidth) {
    if (measureRich(ctx, runs, images, 15) <= maxWidth) return runs;
    const out = [];
    let width = 0;
    for (const run of runs){
        if (run.kind === 'emoji') {
            const box = images.has(run.id) ? 17 + 2 : 0;
            if (width + box > maxWidth) break;
            width += box;
            out.push(run);
            continue;
        }
        let text = '';
        for (const char of run.value){
            const next = ctx.measureText(`${text}${char}`).width;
            if (width + next > maxWidth) {
                out.push({
                    kind: 'text',
                    value: `${text}…`
                });
                return out;
            }
            text += char;
        }
        width += ctx.measureText(text).width;
        out.push({
            kind: 'text',
            value: text
        });
    }
    return out;
}
/**
 * Greedy wrap of rich runs into at most `maxLines` lines of `maxWidth` pixels. Words break on
 * spaces; a custom emoji is never split from the word it follows.
 */ export function wrapRich(ctx, runs, images, maxWidth, maxLines) {
    const tokens = [];
    for (const run of runs){
        if (run.kind === 'emoji') {
            tokens.push([
                run
            ]);
            continue;
        }
        const parts = run.value.split(/(\s+)/).filter((part)=>part.length > 0);
        for (const part of parts)tokens.push([
            {
                kind: 'text',
                value: part
            }
        ]);
    }
    const lines = [];
    let line = [];
    const push = ()=>{
        if (line.length > 0) lines.push(line);
        line = [];
    };
    for (const token of tokens){
        const candidate = [
            ...line,
            ...token
        ];
        if (measureRich(ctx, candidate, images, 15) <= maxWidth || line.length === 0) {
            line = candidate;
            continue;
        }
        push();
        if (lines.length === maxLines) break;
        line = token;
    }
    push();
    const kept = lines.slice(0, maxLines);
    if (lines.length > maxLines && kept.length === maxLines) {
        const last = kept[maxLines - 1];
        if (last) kept[maxLines - 1] = truncateRich(ctx, last, images, maxWidth);
    }
    return kept;
}
