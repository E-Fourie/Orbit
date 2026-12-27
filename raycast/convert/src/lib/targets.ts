import fs from "node:fs";
import path from "node:path";

export type Kind = "image" | "pdf" | "doc" | "slides" | "sheet";
export type Format = "jpg" | "png" | "webp" | "heic" | "avif" | "tiff" | "gif" | "bmp" | "pdf";

const KINDS: Record<Kind, string[]> = {
  image: ["jpg", "jpeg", "png", "webp", "heic", "heif", "avif", "tif", "tiff", "gif", "bmp", "svg", "psd", "ico", "icns", "jp2", "dng", "cr2", "cr3", "nef", "arw", "raf"],
  pdf: ["pdf"],
  doc: ["docx", "doc", "rtf", "odt", "txt", "html", "htm", "pages"],
  slides: ["pptx", "ppt", "key", "odp"],
  sheet: ["xlsx", "xls", "csv", "numbers", "ods"],
};
const SAME: Record<string, string> = { jpeg: "jpg", tif: "tiff", heif: "heic" };

/** The order they're listed in: what people convert to most comes first. */
export const FORMATS: { id: Format; name: string; note: string }[] = [
  { id: "jpg", name: "JPG", note: "Opens everywhere, small" },
  { id: "png", name: "PNG", note: "No quality loss, keeps transparency" },
  { id: "pdf", name: "PDF", note: "A document" },
  { id: "webp", name: "WebP", note: "Small, for websites" },
  { id: "heic", name: "HEIC", note: "Small, for Apple devices" },
  { id: "avif", name: "AVIF", note: "Smallest, for newer browsers" },
  { id: "tiff", name: "TIFF", note: "For printing and editing" },
  { id: "gif", name: "GIF", note: "256 colours, first frame only" },
  { id: "bmp", name: "BMP", note: "Uncompressed, for older programs" },
];

export const ext = (file: string) => path.extname(file).slice(1).toLowerCase();
export const kindOf = (file: string): Kind | null => (Object.keys(KINDS) as Kind[]).find((k) => KINDS[k].includes(ext(file))) ?? null;

/** What one file can become. Never the type it already is. */
export function targetsOf(file: string): Format[] {
  const kind = kindOf(file);
  if (!kind) return [];
  if (kind === "pdf") return ["jpg", "png"];
  if (kind !== "image") return ["pdf"];
  const now = SAME[ext(file)] ?? ext(file);
  return FORMATS.map((f) => f.id).filter((f) => f !== now);
}

/** What the selection can become: anything at least one file can. Files already in that type, or that can't be, are left. */
export function targets(files: string[]): { format: Format; files: string[] }[] {
  return FORMATS.map((f) => ({ format: f.id, files: files.filter((x) => targetsOf(x).includes(f.id)) })).filter((t) => t.files.length);
}

/** Same folder, same name, new extension. If that's taken, "name 2.jpg", as Finder does. Nothing is ever replaced. */
export function freeName(file: string, format: string, taken: (p: string) => boolean = fs.existsSync): string {
  const dir = path.dirname(file), base = path.basename(file, path.extname(file));
  for (let n = 1; ; n++) {
    const p = path.join(dir, `${base}${n > 1 ? ` ${n}` : ""}.${format}`);
    if (!taken(p)) return p;
  }
}

/** Names for a PDF's pages: "report 01.png", "report 02.png"; just "report.png" when there's one. */
export function pageNames(file: string, format: string, pages: number, taken: (p: string) => boolean = fs.existsSync): string[] {
  if (pages === 1) return [freeName(file, format, taken)];
  const dir = path.dirname(file), base = path.basename(file, path.extname(file)), width = Math.max(2, String(pages).length);
  for (let n = 1; ; n++) {
    const names = Array.from({ length: pages }, (_, i) => path.join(dir, `${base}${n > 1 ? ` (${n})` : ""} ${String(i + 1).padStart(width, "0")}.${format}`));
    if (!names.some(taken)) return names;
  }
}
