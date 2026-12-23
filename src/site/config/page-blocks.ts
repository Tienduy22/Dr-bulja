/**
 * Reconstructs route-facing values from EmDash block fields without losing
 * editorial control in Admin. Published entries may present the blocks payload
 * as an array, a JSON string, or a wrapper after a loader/version boundary.
 */
export type PageBlock = { _type: string; _version?: number; _key?: string; [key: string]: unknown };

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function parseValue(value: unknown): unknown {
  if (typeof value !== "string") return value;
  const trimmed = value.trim();
  if (!(trimmed.startsWith("[") || trimmed.startsWith("{"))) return value;
  try { return JSON.parse(trimmed); } catch { return value; }
}

export function readPageFields(source: unknown): Record<string, unknown> {
  const data = asRecord(parseValue(source));
  if (!data) return {};
  const result: Record<string, unknown> = { ...data };
  const parsed = parseValue(data.layout);
  const wrapped = asRecord(parsed);
  const layout = Array.isArray(parsed)
    ? parsed
    : Array.isArray(wrapped?.blocks) ? wrapped.blocks
    : [];
  if (layout.length) result.layout = layout;
  for (const entry of layout) {
    const block = asRecord(parseValue(entry));
    if (!block) continue;
    const fields = asRecord(block.fields) ?? block;
    for (const [name, value] of Object.entries(fields)) {
      if (name.startsWith("_") || name === "layout") continue;
      result[name] = value;
    }
  }
  return result;
}
