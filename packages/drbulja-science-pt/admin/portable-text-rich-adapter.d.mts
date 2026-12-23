export type PT = Record<string, any>;
export function canRichEdit(block: PT): boolean;
export function toTiptap(blocks: PT[]): PT;
export function fromTiptap(content: PT[], originals: PT[]): PT[];
