// Every conversion, for real, on this Mac: npm run helper && npm run selftest
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { combine, convert, Env, run } from "../src/lib/convert";
import { Format } from "../src/lib/targets";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "convert test ")); // a space, as real folders have
const at = (n: string) => path.join(dir, n);
const env: Env = { helper: path.resolve("assets/convert-helper"), webp: path.resolve("assets/webp_enc.wasm"), work: at("work"), quality: 90 };
let bad = 0;
const check = (name: string, ok: boolean, got: unknown = "") => {
  console.log(`${ok ? "✓" : "✗"} ${name}${ok ? "" : `  (got ${JSON.stringify(got)})`}`);
  if (!ok) bad++;
};
/** Width, height, and the colour at a point (0–1 across and down). */
async function look(file: string) {
  const raw = at("look.rgba");
  const [w, h] = (await run(env.helper, ["rgba", file, raw])).split(" ").map(Number);
  const b = fs.readFileSync(raw);
  return { w, h, at: (x: number, y: number) => [...b.subarray((Math.floor(y * (h - 1)) * w + Math.floor(x * (w - 1))) * 4).subarray(0, 4)] };
}
const near = (a: number[], b: number[], by = 30) => a.every((v, i) => Math.abs(v - b[i]) <= by);
const RED = [255, 0, 0, 255], BLUE = [0, 0, 255, 255], WHITE = [255, 255, 255, 255];

async function main() {
  // 300×200: red top left, blue bottom right, see-through elsewhere
  fs.writeFileSync(at("art.svg"), `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="200"><rect width="150" height="100" fill="#f00"/><rect x="150" y="100" width="150" height="100" fill="#00f"/></svg>`);
  const [png] = await convert(env, at("art.svg"), "png");
  let i = await look(png);
  check("SVG to PNG", i.w === 1024 && Math.abs(i.h - 683) < 2 && near(i.at(0.2, 0.2), RED) && near(i.at(0.8, 0.8), BLUE), [i.w, i.h, i.at(0.2, 0.2)]);
  check("PNG stays see-through", i.at(0.8, 0.2)[3] === 0, i.at(0.8, 0.2));

  const can = (await run(env.helper, ["formats"])).split(" ");
  console.log(`  this Mac saves: ${can.join(" ")}`);
  for (const f of ["jpg", "webp", "heic", "avif", "tiff", "gif", "bmp"] as Format[]) {
    if (f !== "webp" && !can.includes(f)) { console.log(`- ${f} skipped`); continue; }
    try {
      const [out] = await convert(env, png, f);
      const o = await look(out);
      const kind = execFileSync("/usr/bin/file", ["-b", out], { encoding: "utf8" }).trim();
      check(`PNG to ${f}: ${kind.slice(0, 50)}`, path.basename(out) === `art.${f}` && o.w === i.w && o.h === i.h && near(o.at(0.2, 0.2), RED) && near(o.at(0.8, 0.8), BLUE), [out, o.w, o.h, o.at(0.2, 0.2), o.at(0.8, 0.8)]);
      if (f === "jpg" || f === "bmp") check(`${f}: see-through turns white`, near(o.at(0.8, 0.2), WHITE), o.at(0.8, 0.2));
      if (f === "webp") check("webp stays see-through", o.at(0.8, 0.2)[3] === 0, o.at(0.8, 0.2));
      if (f === "heic" || f === "webp") check(`${f} back to jpg gets a free name`, path.basename((await convert(env, out, "jpg"))[0]).startsWith("art "));
    } catch (e) {
      check(`PNG to ${f}`, false, (e as Error).message);
    }
  }

  // A photo stored on its side, with a note to turn it (as phones do)
  const jpg = fs.readFileSync(at("art.jpg"));
  const exif = Buffer.from("ffe100224578696600004d4d002a00000008000101120003000000010006000000000000", "hex");
  let rest = jpg.subarray(2);
  while (rest[0] === 0xff && (rest[1] === 0xe0 || rest[1] === 0xe1)) rest = rest.subarray(2 + rest.readUInt16BE(2)); // its own header would win
  fs.writeFileSync(at("phone.jpg"), Buffer.concat([jpg.subarray(0, 2), exif, rest]));
  for (const f of ["png", "webp"] as Format[]) {
    const p = await look((await convert(env, at("phone.jpg"), f))[0]);
    check(`a photo on its side comes out upright (${f})`, p.w === i.h && p.h === i.w && near(p.at(0.8, 0.2), RED) && near(p.at(0.2, 0.8), BLUE), [p.w, p.h, p.at(0.8, 0.2)]);
  }

  const [one] = await convert(env, png, "pdf");
  check("image to PDF", (await run(env.helper, ["pages", one])) === "1");
  const all = await combine(env, [at("phone.jpg"), png, at("art.jpg")]);
  check("three images in one PDF", (await run(env.helper, ["pages", all[0]])) === "3" && path.basename(all[0]) === "phone.pdf", all);
  const pages = await convert(env, all[0], "png");
  check("PDF to one image per page", pages.map((x) => path.basename(x)).join() === "phone 01.png,phone 02.png,phone 03.png", pages);
  i = await look(pages[0]);
  check("pages come out the right way up", i.h > i.w && near(i.at(0.8, 0.2), RED) && near(i.at(0.2, 0.8), BLUE), [i.w, i.h, i.at(0.8, 0.2)]);

  fs.writeFileSync(at("notes.txt"), Array.from({ length: 150 }, (_, n) => `Line ${n + 1} of some notes — café.`).join("\n"));
  await run(env.helper, ["text-pdf", at("notes.txt"), at("plain.pdf")]);
  check("plain text to a PDF of several pages", Number(await run(env.helper, ["pages", at("plain.pdf")])) >= 2, await run(env.helper, ["pages", at("plain.pdf")]));
  const text = await look((await convert(env, at("plain.pdf"), "png"))[0]);
  let ink = 0;
  for (let y = 0; y < 1; y += 0.002) for (let x = 0; x < 0.5; x += 0.005) if (text.at(x, y)[0] < 128) ink++;
  check("the text is on the page", ink > 50, ink);
  execFileSync("/usr/bin/textutil", ["-convert", "docx", at("notes.txt"), "-output", at("report.docx")]);
  try {
    const [doc] = await convert(env, at("report.docx"), "pdf");
    check("Word document to PDF", Number(await run(env.helper, ["pages", doc])) >= 2 && path.basename(doc) === "report.pdf");
  } catch (e) {
    check("Word document to PDF", false, (e as Error).message);
  }
  fs.writeFileSync(at("broken.png"), "not an image");
  const before = fs.readdirSync(dir).length;
  const msg = await convert(env, at("broken.png"), "jpg").then(() => "", (e: Error) => e.message);
  check("a broken file says so and leaves nothing behind", msg === "Couldn't read this image." && fs.readdirSync(dir).length === before, msg);
}

main()
  .catch((e) => check("finished", false, (e as Error).message))
  .finally(() => {
    if (process.env.KEEP) console.log(dir);
    else fs.rmSync(dir, { recursive: true, force: true });
    console.log(bad ? `\n${bad} failed` : "\nAll conversions work.");
    process.exit(bad ? 1 : 0);
  });
