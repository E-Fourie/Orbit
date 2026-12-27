// Documents, slides and sheets to PDF, using whichever app on this Mac does it best.
import fs from "node:fs";
import path from "node:path";
import { Env, run } from "./convert";
import { ext, Kind } from "./targets";

const STEM = "Converting to PDF"; // our own copy's name, so your open documents are never the ones touched
const app = (name: string) => ["/Applications", `${process.env.HOME}/Applications`].map((d) => `${d}/${name}.app`).find((p) => fs.existsSync(p));

/**
 * Microsoft apps are given a copy to open from one fixed folder, and save the PDF there too. They're sandboxed, so the
 * first time each may ask for access to that folder; a new folder each time would mean asking every time.
 */
const microsoft = (name: string, items: string, save: string) => `
on run argv
  set {stem, outPath, wasOpen} to argv
  set outFile to POSIX file outPath
  set oldStyle to outFile as text -- "Macintosh HD:Users:…", which some versions want instead
  tell application "${name}"
    set d to missing value
    repeat 240 times
      repeat with x in (get ${items})
        if (name of x) starts with stem then set d to contents of x
      end repeat
      if d is not missing value then exit repeat
      delay 0.25
    end repeat
    if d is missing value then error "${name} didn't open the file."
    repeat with q in {outPath, oldStyle}
      set p to contents of q
      set oops to ""
      try
        with timeout of 170 seconds
          ${save}
        end timeout
        exit repeat
      on error m
        set oops to m
      end try
    end repeat
    repeat with x in (get ${items})
      if (name of x) starts with stem then
        close x saving no
        exit repeat
      end if
    end repeat
    if wasOpen is "no" and (count of ${items}) is 0 then quit
    if oops is not "" then error oops
  end tell
end run`;

const SCRIPTS = {
  "Microsoft Word": microsoft("Microsoft Word", "documents", `save as d file name p file format format PDF`),
  "Microsoft PowerPoint": microsoft("Microsoft PowerPoint", "presentations", `save d in outFile as save as PDF`),
  "Microsoft Excel": microsoft("Microsoft Excel", "workbooks", `save workbook as d filename p file format PDF file format with overwrite`),
};
const iwork = (name: string) => `
on run argv
  set {inPath, outPath, wasOpen} to argv
  set inFile to POSIX file inPath
  set outFile to POSIX file outPath
  tell application "${name}"
    set d to open inFile
    set oops to ""
    try
      with timeout of 170 seconds
        export d to outFile as PDF
      end timeout
    on error m
      set oops to m
    end try
    close d saving no
    if wasOpen is "no" and (count of documents) is 0 then quit
    if oops is not "" then error oops
  end tell
end run`;

const isOpen = (name: string) => run("/usr/bin/pgrep", ["-f", `/${name}.app/Contents/MacOS/`]).then(() => "yes", () => "no");

const CHOICE: Record<"doc" | "slides" | "sheet", [keyof typeof SCRIPTS, string, string]> = {
  doc: ["Microsoft Word", "Pages", "pages"],
  slides: ["Microsoft PowerPoint", "Keynote", "key"],
  sheet: ["Microsoft Excel", "Numbers", "numbers"],
};

export async function officeToPdf(env: Env, file: string, kind: Exclude<Kind, "image" | "pdf">, out: string): Promise<void> {
  const [ms, apple, own] = CHOICE[kind];
  if (ext(file) !== own && app(ms)) {
    await fs.promises.mkdir(env.work, { recursive: true });
    const copy = path.join(env.work, `${STEM}.${ext(file)}`), pdf = path.join(env.work, `${STEM}.pdf`);
    await Promise.all([copy, pdf].map((f) => fs.promises.rm(f, { force: true })));
    try {
      await fs.promises.copyFile(file, copy);
      const was = await isOpen(ms);
      // `open` hands the app permission to read the file, which asking it by script wouldn't. -g keeps it in the background.
      await run("/usr/bin/open", ["-g", "-a", app(ms)!, copy]);
      await run("/usr/bin/osascript", ["-e", SCRIPTS[ms], STEM, pdf, was]);
      await fs.promises.copyFile(pdf, out);
    } finally {
      await Promise.all([copy, pdf].map((f) => fs.promises.rm(f, { force: true })));
    }
    return;
  }
  if (app(apple) && !["html", "htm", "odt", "odp", "ods"].includes(ext(file))) {
    await run("/usr/bin/osascript", ["-e", iwork(apple), file, out, await isOpen(apple)]);
    return;
  }
  const libre = app("LibreOffice");
  if (libre && ext(file) !== own) {
    const dir = path.dirname(out);
    await run(`${libre}/Contents/MacOS/soffice`, ["--headless", "--convert-to", "pdf", "--outdir", dir, file]);
    await fs.promises.rename(path.join(dir, path.basename(file, path.extname(file)) + ".pdf"), out);
    return;
  }
  if (kind === "doc" && ext(file) !== own) {
    await run(env.helper, ["text-pdf", file, out]); // text and basic formatting only
    return;
  }
  throw new Error(ext(file) === own ? `This needs ${apple}.` : `This needs ${ms}, ${apple} or LibreOffice.`);
}
