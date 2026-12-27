// The conversions themselves. No Raycast in here, so test/selftest.ts can run them for real on a Mac.
import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import encodeWebp, { init } from "@jsquash/webp/encode.js";
import { officeToPdf } from "./office";
import { Format, freeName, kindOf, pageNames } from "./targets";

export interface Env {
  /** the compiled helper/convert.swift */
  helper: string;
  /** @jsquash/webp's encoder */
  webp: string;
  /** a folder of our own for Office to read and write in */
  work: string;
  quality: number;
}

export const run = (cmd: string, args: string[], timeout = 400_000) =>
  new Promise<string>((resolve, reject) =>
    execFile(cmd, args, { timeout, maxBuffer: 8 << 20 }, (e, out, err) =>
      e
        ? reject(new Error((e as NodeJS.ErrnoException).code === "ENOENT" ? "The converter isn't set up. Run raycast/install.sh from the Orbit folder." : err.trim().split("\n").pop() || (e.killed ? "It took too long." : e.message)))
        : resolve(out.trim()),
    ),
  );

/** Write to a temporary folder first, then move into place, so a failed conversion never leaves half a file behind. */
async function viaTemp(outs: string[], make: (tmp: string[]) => Promise<unknown>): Promise<string[]> {
  const dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), "convert-"));
  try {
    const tmp = outs.map((o, i) => path.join(dir, `${i}${path.extname(o)}`));
    await make(tmp);
    for (const [i, t] of tmp.entries()) {
      if (!(await fs.promises.stat(t).catch(() => null))?.size) throw new Error("Nothing was saved.");
      await fs.promises.copyFile(t, outs[i], fs.constants.COPYFILE_EXCL); // never over an existing file
    }
    return outs;
  } finally {
    await fs.promises.rm(dir, { recursive: true, force: true });
  }
}

const initWebp = init as (wasm: WebAssembly.Module, options: object) => Promise<unknown>; // its types leave out the second
let webpReady: Promise<unknown> | null = null;
async function toWebp(env: Env, file: string, out: string) {
  webpReady ??= fs.promises.readFile(env.webp).then((b) => initWebp(new WebAssembly.Module(b), { locateFile: () => env.webp }));
  await webpReady;
  const raw = out + ".rgba";
  const [width, height] = (await run(env.helper, ["rgba", file, raw])).split(" ").map(Number);
  const data = new Uint8ClampedArray(await fs.promises.readFile(raw));
  const buf = await encodeWebp({ data, width, height, colorSpace: "srgb" } as ImageData, { quality: env.quality });
  await fs.promises.writeFile(out, Buffer.from(buf));
}

/** Convert one file. Returns what it saved (one per page for a PDF to images). */
export async function convert(env: Env, file: string, format: Format): Promise<string[]> {
  const kind = kindOf(file);
  if (kind === "pdf") {
    const pages = Number(await run(env.helper, ["pages", file]));
    return viaTemp(pageNames(file, format, pages), (tmp) => run(env.helper, ["pdf-images", file, String(env.quality), ...tmp]));
  }
  if (kind === "image") {
    const out = [freeName(file, format)];
    if (format === "pdf") return viaTemp(out, ([t]) => run(env.helper, ["images-pdf", t, file]));
    if (format === "webp") return viaTemp(out, ([t]) => toWebp(env, file, t));
    return viaTemp(out, ([t]) => run(env.helper, ["image", file, t, String(env.quality)]));
  }
  if (kind && format === "pdf") return viaTemp([freeName(file, "pdf")], ([t]) => officeToPdf(env, file, kind, t));
  throw new Error(`Can't convert ${path.basename(file)} to ${format.toUpperCase()}.`);
}

/** Several images, in the order given, as the pages of one PDF named after the first. */
export const combine = (env: Env, files: string[]) => viaTemp([freeName(files[0], "pdf")], ([t]) => run(env.helper, ["images-pdf", t, ...files]));
