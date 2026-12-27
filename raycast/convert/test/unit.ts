import assert from "node:assert/strict";
import { test } from "node:test";
import { freeName, pageNames, targets, targetsOf } from "../src/lib/targets";

const has = (...t: string[]) => (p: string) => t.includes(p);

test("a type is never offered to itself, whatever it's called", () => {
  assert.ok(!targetsOf("/a/x.JPEG").includes("jpg"));
  assert.ok(!targetsOf("/a/x.tif").includes("tiff"));
  assert.deepEqual(targetsOf("/a/x.pdf"), ["jpg", "png"]);
  assert.deepEqual(targetsOf("/a/x.docx"), ["pdf"]);
  assert.deepEqual(targetsOf("/a/x.zip"), []);
});
test("a mixed selection offers what any of it can become", () => {
  const t = targets(["/a/1.png", "/a/2.docx", "/a/3.pdf"]);
  assert.deepEqual(t.find((x) => x.format === "pdf")!.files, ["/a/1.png", "/a/2.docx"]);
  assert.deepEqual(t.find((x) => x.format === "png")!.files, ["/a/3.pdf"]);
});
test("same folder, same name, and never over another file", () => {
  assert.equal(freeName("/a/my photo.v2.heic", "jpg", has()), "/a/my photo.v2.jpg");
  assert.equal(freeName("/a/x.png", "jpg", has("/a/x.jpg", "/a/x 2.jpg")), "/a/x 3.jpg");
});
test("PDF pages are numbered so they sort, and stay together", () => {
  assert.deepEqual(pageNames("/a/x.pdf", "png", 1, has()), ["/a/x.png"]);
  assert.deepEqual(pageNames("/a/x.pdf", "png", 2, has()), ["/a/x 01.png", "/a/x 02.png"]);
  assert.deepEqual(pageNames("/a/x.pdf", "png", 2, has("/a/x 02.png")), ["/a/x (2) 01.png", "/a/x (2) 02.png"]);
});
