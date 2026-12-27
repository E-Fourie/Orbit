import fs from "node:fs";
import path from "node:path";
import { environment, getPreferenceValues, getSelectedFinderItems, launchCommand, LaunchType, open, showHUD, showInFinder, showToast, Toast } from "@raycast/api";
import { combine, convert, Env } from "./convert";
import { Format, FORMATS, kindOf, targets } from "./targets";

export const NOTHING = "Click a file in Finder first, then open Raycast.";

export const env = (): Env => ({
  helper: path.join(environment.assetsPath, "convert-helper"),
  webp: path.join(environment.assetsPath, "webp_enc.wasm"),
  work: path.join(environment.supportPath, "work"),
  quality: Number(getPreferenceValues<{ quality?: string }>().quality) || 90,
});

/** The files selected in Finder that can be converted, in name order (so "page 2" comes before "page 10"). */
export async function selection(): Promise<string[]> {
  let items: string[];
  try {
    items = (await getSelectedFinderItems()).map((x) => x.path.replace(/\/$/, ""));
  } catch {
    throw new Error(NOTHING);
  }
  if (!items.length) throw new Error(NOTHING);
  // Pages, Keynote and Numbers files can be folders that look like files, so only plain folders are turned away.
  const files = items.filter((f) => kindOf(f));
  if (!files.length) throw new Error(items.length === 1 ? `${path.basename(items[0])} isn't a type this can convert.` : "None of these can be converted.");
  return files.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
}

/** Convert with a running toast, then say where it went. */
export async function convertAll(files: string[], format: Format | "combined"): Promise<void> {
  const toast = await showToast({ style: Toast.Style.Animated, title: "Converting…", message: files.length === 1 ? path.basename(files[0]) : `${files.length} files` });
  // Word and the others may ask for permission the first time, behind other windows.
  const hint = setTimeout(() => (toast.message = "Still going. If an app is asking for permission, allow it."), 15_000);
  const saved: string[] = [], failed: string[] = [];
  let why = "";
  const attempt = async (name: string, go: () => Promise<string[]>) => {
    try {
      saved.push(...(await go()));
    } catch (e) {
      failed.push(name);
      why = (e as Error).message;
    }
  };
  if (format === "combined") await attempt(path.basename(files[0]), () => combine(env(), files));
  else
    for (const [i, f] of files.entries()) {
      if (files.length > 1) toast.message = `${i + 1} of ${files.length}: ${path.basename(f)}`;
      await attempt(path.basename(f), () => convert(env(), f, format));
    }
  clearTimeout(hint);
  if (!failed.length) {
    await toast.hide();
    await showHUD(saved.length === 1 ? `Saved ${path.basename(saved[0])}` : `Saved ${saved.length} files`);
    return;
  }
  toast.style = Toast.Style.Failure;
  toast.title = saved.length ? `Saved ${saved.length}, couldn't convert ${failed.length}` : `Couldn't convert ${failed.length === 1 ? failed[0] : `${failed.length} files`}`;
  toast.message = why;
  if (saved.length) toast.primaryAction = { title: "Show in Finder", onAction: () => showInFinder(saved[0]) };
  else if (failed.length === 1 && files.length === 1 && fs.existsSync(files[0])) toast.primaryAction = { title: "Open the File", onAction: () => open(files[0]) };
}

export interface Job {
  files: string[];
  format: Format | "combined";
}

/** The one-step commands: Convert to PDF, JPG or PNG. Convert File hands its choice to one of these (see hand). */
export async function quick(format: Format, job?: Job): Promise<void> {
  if (job) return convertAll(job.files, job.format);
  try {
    const files = await selection();
    const can = targets(files).find((t) => t.format === format)?.files;
    const name = FORMATS.find((f) => f.id === format)!.name;
    if (!can) throw new Error(files.length === 1 ? `${path.basename(files[0])} can't be saved as ${name}, or already is.` : `None of these can be saved as ${name}.`);
    await convertAll(can, format);
  } catch (e) {
    await showToast({ style: Toast.Style.Failure, title: "Nothing converted", message: (e as Error).message });
  }
}

/**
 * Run a job in a command of its own. Raycast stops a command with a window soon after the window closes, which would
 * cut off a long document; one without a window runs until it's done.
 */
export async function hand(job: Job): Promise<void> {
  try {
    await launchCommand({ name: "to-pdf", type: LaunchType.UserInitiated, context: { ...job } });
  } catch {
    await convertAll(job.files, job.format); // Convert to PDF is turned off in Raycast's settings
  }
}
