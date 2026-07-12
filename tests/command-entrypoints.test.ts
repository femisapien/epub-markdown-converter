import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import * as pathUtils from "../src/path-utils";

describe("EPUB command entry points", () => {
  it("registers an always-visible command instead of a context-hidden checkCallback", () => {
    const mainPath = fileURLToPath(new URL("../src/main.ts", import.meta.url));
    const source = readFileSync(mainPath, "utf8");

    expect(source).toContain("callback:");
    expect(source).not.toContain("checkCallback:");
  });

  it("finds EPUB files case-insensitively and sorts them by path", () => {
    expect(pathUtils).toHaveProperty("findEpubFiles");

    const files = [
      { path: "Zeta/Book.EPUB", extension: "EPUB" },
      { path: "Notes/readme.md", extension: "md" },
      { path: "Alpha/book.epub", extension: "epub" }
    ];

    const findEpubFiles = (
      pathUtils as unknown as {
        findEpubFiles: (items: typeof files) => typeof files;
      }
    ).findEpubFiles;

    expect(findEpubFiles(files).map((file) => file.path)).toEqual([
      "Alpha/book.epub",
      "Zeta/Book.EPUB"
    ]);
  });
});
