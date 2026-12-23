const allowed = new Set(['strong', 'em', 'sub', 'sup', 'strike-through', 'code', 'underline']);
export function canRichEdit(block) {
    if (block?._type !== 'block')
        return false;
    if (!Array.isArray(block.children) || block.children.some((c) => c._type !== 'span'))
        return false;
    // Never pass unsupported annotations into TipTap: preserving scientific data is more important than rich editing.
    if ((block.markDefs || []).some((d) => d._type !== 'link' || typeof d.href !== 'string' || !/^(https?:\/\/|\/|#)/i.test(d.href))) return false;
    if (block.children.some((s) => Object.keys(s).some(k => !['_type','_key','text','marks'].includes(k)))) return false;
    const defKeys = new Set((block.markDefs || []).map((d) => d._key));
    return block.children.every((s) => (s.marks || []).every((mark) => allowed.has(mark) || defKeys.has(mark)));
}
function ptToTiptap(block) {
    const links = new Map((block.markDefs || []).filter((d) => d._type === 'link').map((d) => [d._key, d.href]));
    const content = (block.children || []).map((span) => ({ type: 'text', text: span.text || '', marks: (span.marks || []).map((mark) => {
            if (links.has(mark))
                return { type: 'link', attrs: { href: links.get(mark) } };
            return { type: mark === 'em' ? 'italic' : mark === 'strong' ? 'bold' : mark === 'strike-through' ? 'strike' : mark === 'sub' ? 'subscript' : mark === 'sup' ? 'superscript' : mark };
        }) })).filter((s) => s.text);
    const nodeType = ['h2', 'h3', 'h4'].includes(block.style) ? 'heading' : block.style === 'blockquote' ? 'blockquote' : 'paragraph';
    const inner = { type: nodeType === 'blockquote' ? 'paragraph' : nodeType, ...(nodeType === 'heading' ? { attrs: { level: Number(block.style.slice(1)) } } : {}), content };
    const out = nodeType === 'blockquote' ? { type: 'blockquote', content: [inner] } : inner;
    if (block.listItem) {
        return { type: block.listItem === 'number' ? 'orderedList' : 'bulletList', content: [{ type: 'listItem', content: [out] }] };
    }
    return out;
}
export function toTiptap(blocks) { return { type: 'doc', content: blocks.map(ptToTiptap) }; }
export function fromTiptap(content, originals) {
    const out = [];
    const add = (node, listItem, level = 1) => {
        if (node.type === 'bulletList' || node.type === 'orderedList') {
            for (const item of node.content || [])
                for (const child of item.content || [])
                    add(child, node.type === 'orderedList' ? 'number' : 'bullet', level);
            return;
        }
        if (node.type === 'blockquote') {
            for (const child of node.content || [])
                add({ ...child, _quote: true }, listItem, level);
            return;
        }
        if (!['heading', 'paragraph'].includes(node.type))
            return;
        const orig = originals[out.length] || {};
        const defs = [];
        const children = [];
        for (const chunk of node.content || []) {
            if (chunk.type === 'hardBreak') {
                children.push({ _type: 'span', _key: `drb-${Math.random().toString(36).slice(2)}`, text: '\n', marks: [] });
                continue;
            }
            if (chunk.type !== 'text')
                continue;
            const marks = [];
            for (const m of chunk.marks || []) {
                if (m.type === 'link') {
                    const href = String(m.attrs?.href || '');
                    const preserved = (orig.markDefs || []).find((d) => d._type === 'link' && d.href === href);
                    const key = preserved?._key || `link-${Math.random().toString(36).slice(2)}`;
                    if (!defs.some((d) => d._key === key))
                        defs.push({ _type: 'link', _key: key, href });
                    marks.push(key);
                }
                else {
                    const mapped = m.type === 'bold' ? 'strong' : m.type === 'italic' ? 'em' : m.type === 'strike' ? 'strike-through' : m.type === 'subscript' ? 'sub' : m.type === 'superscript' ? 'sup' : m.type;
                    if (allowed.has(mapped))
                        marks.push(mapped);
                }
            }
            children.push({ _type: 'span', _key: `drb-${Math.random().toString(36).slice(2)}`, text: chunk.text || '', marks });
        }
        if (!children.length)
            children.push({ _type: 'span', _key: `drb-${Math.random().toString(36).slice(2)}`, text: '', marks: [] });
        const style = node._quote ? 'blockquote' : node.type === 'heading' ? `h${node.attrs?.level || 2}` : 'normal';
        const result = { ...orig, _type: 'block', _key: orig._key || `drb-${Math.random().toString(36).slice(2)}`, style, children, markDefs: defs };
        delete result.listItem;
        delete result.level;
        if (listItem) {
            result.listItem = listItem;
            result.level = level;
        }
        out.push(result);
    };
    for (const node of content || [])
        add(node);
    return out;
}
