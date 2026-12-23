/**
 * Dr Bulja patent registry is organized by the filing date inside the original
 * WordPress patent entry — NOT by the date that entry was published on the blog.
 * No CMS records or historical timestamps are changed here.
 */

const MONTHS: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6,
  jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
};

export interface PatentSourceMetadata {
  filedDate: string | null;
  filedYear: string;
  recordType: "Application" | "Grant" | null;
  publicationNumber: string | null;
  patentNumber: string | null;
  patentKey: string;
}

export interface PatentRegistryRecord extends PatentSourceMetadata {
  title: string;
  featuredImage?: unknown;
}

function visibleSourceText(sourceHtml: string): string {
  return sourceHtml
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&(?:nbsp|#160|#x0*a0);/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Read only original source fields; never infer a filing date from publishedAt. */
export function parsePatentSource(title: string, contentHtml: string | null | undefined): PatentSourceMetadata {
  const text = visibleSourceText(contentHtml ?? "");
  const filed = /\bFiled\s*:?\s*([a-z]{3,9})\s+(\d{1,2}),?\s+(\d{4})\b/i.exec(text);
  let filedDate: string | null = null;
  if (filed) {
    const month = MONTHS[filed[1].slice(0, 3).toLowerCase()];
    const day = Number(filed[2]);
    const year = Number(filed[3]);
    if (month && day >= 1 && day <= 31 && year >= 1800 && year <= 2100) {
      const candidate = new Date(Date.UTC(year, month - 1, day));
      if (candidate.getUTCFullYear() === year && candidate.getUTCMonth() === month - 1 && candidate.getUTCDate() === day) {
        filedDate = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      }
    }
  }
  const recordType = /\bType\s*:?\s*(Application|Grant)\b/i.exec(text)?.[1] ?? null;
  const publicationNumber = /\b(?:Patent\s+)?Publication\s+(?:number|No\.?)\s*:?\s*(\d{7,12})\b/i.exec(text)?.[1] ?? null;
  const patentNumber = /\bPatent\s+(?:Grant\s+)?number\s*:?\s*(\d{6,12})\b/i.exec(text)?.[1] ?? null;
  const titleKey = title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return {
    filedDate,
    filedYear: filedDate?.slice(0, 4) ?? "Undated",
    recordType: recordType ? (recordType.toLowerCase() === "grant" ? "Grant" : "Application") : null,
    publicationNumber,
    patentNumber,
    patentKey: publicationNumber ? `publication:${publicationNumber}` : patentNumber ? `patent:${patentNumber}` : `title:${titleKey}:${filedDate ?? "unknown"}`,
  };
}

/**
 * The WordPress export contains both Application and Grant versions of some
 * inventions, and sometimes two versions of the same record. Display one
 * dossier per invention to match the approved 24-record archive. The source
 * records remain intact and addressable individually in EmDash.
 */
export function createPatentRegistry<T extends PatentRegistryRecord>(records: readonly T[]): T[] {
  const unique: T[] = [];
  for (const record of records) {
    // Match by EITHER shared patent publication or shared granted-patent number.
    // Grant entries can carry both numbers while Application entries carry just one.
    const matchIndex = unique.findIndex(existing =>
      (record.publicationNumber != null && existing.publicationNumber === record.publicationNumber) ||
      (record.patentNumber != null && existing.patentNumber === record.patentNumber) ||
      (record.publicationNumber == null && record.patentNumber == null && existing.patentKey === record.patentKey)
    );
    if (matchIndex < 0) {
      unique.push(record);
    } else {
      const current = unique[matchIndex];
      // The approved patent archive prefers the Application dossier when
      // both Application and Grant represent one invention.
      const candidateHasFigure = Boolean(record.featuredImage);
      const currentHasFigure = Boolean(current.featuredImage);
      if ((candidateHasFigure && !currentHasFigure) ||
          (candidateHasFigure === currentHasFigure && record.recordType === "Application" && current.recordType !== "Application")) {
        unique[matchIndex] = record;
      }
    }
  }
  return unique.sort((a, b) => {
    const dateOrder = (b.filedDate ?? "").localeCompare(a.filedDate ?? "");
    return dateOrder || a.title.localeCompare(b.title, "en");
  });
}
