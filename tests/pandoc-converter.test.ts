// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import * as epubConverter from "../src/epub-converter";
import type { ConverterSettings } from "../src/types";
import type { ConversionResult } from "../src/types";

const SETTINGS: ConverterSettings = {
  addHorizontalRules: true,
  pageLabelStyle: "plain",
  sourceAction: "keep",
  writeMetadata: false,
  overwriteExisting: false,
  openAfterConversion: false,
  confirmBeforeDelete: true,
  conversionEngine: "pandoc",
  pandocPath: ""
};

describe("Pandoc Markdown normalization", () => {
  it("converts Pandoc chart HTML and page spans while retaining a GFM table", () => {
    expect(epubConverter).toHaveProperty("normalizePandocMarkdown");

    const normalizePandocMarkdown = (
      epubConverter as unknown as {
        normalizePandocMarkdown: (
          markdown: string,
          mediaPaths: Map<string, string>,
          settings: ConverterSettings
        ) => { markdown: string; pageCount: number };
      }
    ).normalizePandocMarkdown;

    const source = `# Chapter One

<span id="ch01.xhtml_page_8" aria-label="page 8" role="doc-pagebreak"></span>

<div class="inline_group">

<img src="media/e9781982135812/images/f0008-01.jpg" class="landscape_60" alt="Image" />

</div>

| LAYOUT            | APPLE | SAMSUNG |
|-------------------|-------|---------|
| Number of banners | 9     | 29      |
`;

    const result = normalizePandocMarkdown(
      source,
      new Map([["media/e9781982135812/images/f0008-01.jpg", "f0008-01.jpg"]]),
      SETTINGS
    );

    expect(result.markdown).toContain("![Image](assets/f0008-01.jpg)");
    expect(result.markdown).not.toContain("<img");
    expect(result.markdown).toContain("| Number of banners | 9     | 29      |");
    expect(result.markdown).toContain("Page 8\n\n---");
    expect(result.pageCount).toBe(2);
  });

  it("prioritizes a configured Pandoc path and includes Windows discovery paths", () => {
    expect(epubConverter).toHaveProperty("pandocExecutableCandidates");

    const pandocExecutableCandidates = (
      epubConverter as unknown as {
        pandocExecutableCandidates: (
          configuredPath: string,
          environment: Record<string, string | undefined>,
          platform: string
        ) => string[];
      }
    ).pandocExecutableCandidates;

    expect(
      pandocExecutableCandidates(
        "D:\\Tools\\pandoc.exe",
        { LOCALAPPDATA: "C:\\Users\\Test\\AppData\\Local" },
        "win32"
      )
    ).toEqual([
      "D:\\Tools\\pandoc.exe",
      "C:\\Program Files\\Pandoc\\pandoc.exe",
      "C:\\Users\\Test\\AppData\\Local\\Pandoc\\pandoc.exe",
      "pandoc"
    ]);
  });

  it("runs Pandoc, collects referenced media, retains metadata, and cleans its workspace", async () => {
    expect(epubConverter).toHaveProperty("convertEpubWithPandoc");

    const calls: Array<{ executable: string; args: string[] }> = [];
    let cleaned = false;
    const baseResult: ConversionResult = {
      markdown: "---\ntitle: \"Test Book\"\n---\n\nBuilt-in output\n",
      metadata: { title: "Test Book", creators: ["Test Author"] },
      assets: [],
      pageCount: 1,
      usedSemanticPageNumbers: false,
      warnings: []
    };

    const convertEpubWithPandoc = (
      epubConverter as unknown as {
        convertEpubWithPandoc: (
          data: ArrayBuffer,
          sourceName: string,
          base: ConversionResult,
          settings: ConverterSettings,
          configuredPath: string,
          runtime: {
            platform: string;
            environment: Record<string, string | undefined>;
            createWorkspace: () => Promise<string>;
            createDirectory: (path: string) => Promise<void>;
            writeBinary: (path: string, data: ArrayBuffer) => Promise<void>;
            readText: (path: string) => Promise<string>;
            run: (executable: string, args: string[], cwd: string) => Promise<void>;
            collectMedia: (root: string) => Promise<Array<{ relativePath: string; mediaType: string; data: ArrayBuffer }>>;
            cleanup: (path: string) => Promise<void>;
          }
        ) => Promise<ConversionResult>;
      }
    ).convertEpubWithPandoc;

    const result = await convertEpubWithPandoc(
      new Uint8Array([1, 2, 3]).buffer,
      "Test Book.epub",
      baseResult,
      { ...SETTINGS, writeMetadata: true },
      "D:\\Missing\\pandoc.exe",
      {
        platform: "win32",
        environment: {},
        createWorkspace: async () => "C:\\Temp\\epub-test",
        createDirectory: async () => undefined,
        writeBinary: async () => undefined,
        readText: async () =>
          '<span aria-label="page 8" role="doc-pagebreak"></span>\n<div><img src="media/OEBPS/chart.jpg" alt="Chart" /></div>',
        run: async (executable, args) => {
          calls.push({ executable, args });
          if (args[0] === "--version" && executable !== "pandoc") throw new Error("not found");
        },
        collectMedia: async () => [
          {
            relativePath: "OEBPS/chart.jpg",
            mediaType: "image/jpeg",
            data: new Uint8Array([255, 216, 255, 217]).buffer
          }
        ],
        cleanup: async () => {
          cleaned = true;
        }
      }
    );

    expect(calls[calls.length - 1]).toEqual({
      executable: "pandoc",
      args: ["source.epub", "-f", "epub", "-t", "gfm", "--wrap=none", "--extract-media=media", "-o", "book.md"]
    });
    expect(result.markdown).toContain('title: "Test Book"');
    expect(result.markdown).toContain("![Chart](assets/chart.jpg)");
    expect(result.assets.map((asset) => asset.outputName)).toEqual(["chart.jpg"]);
    expect(result.metadata).toEqual(baseResult.metadata);
    expect(cleaned).toBe(true);
  });

  it("moves an inline page marker outside its paragraph instead of splitting a sentence", () => {
    const result = epubConverter.normalizePandocMarkdown(
      `The intense style we recognize as uniquely van <span aria-label="page 199" role="doc-pagebreak"></span>Gogh’s did not arrive fully formed.

It emerged slowly through incremental change.`,
      new Map(),
      SETTINGS
    );

    expect(result.markdown).toContain(
      "The intense style we recognize as uniquely van Gogh’s did not arrive fully formed."
    );
    expect(result.markdown).not.toContain("uniquely van\n\nPage");
    expect(result.markdown).not.toMatch(/Page 199[\s\S]{0,20}Gogh’s/);
  });

  it("keeps numbered list items intact when page markers occur after their prefixes", () => {
    const result = epubConverter.normalizePandocMarkdown(
      `1.  **Become a collector.** First item.
2.  **Spot the difference.** Second item.
3.  <span aria-label="page 202" role="doc-pagebreak"></span>**Think in blueprints.** Third item.
4.  **Don’t mimic, evolve.** Fourth item.
7.  <span aria-label="page 203" role="doc-pagebreak"></span>7**Take the risk out of risk taking.** Seventh item.
8.  **Distrust comfort.** Eighth item.`,
      new Map(),
      SETTINGS
    );

    expect(result.markdown).toContain("3.  **Think in blueprints.** Third item.");
    expect(result.markdown).toContain("7.  **Take the risk out of risk taking.** Seventh item.");
    expect(result.markdown).not.toMatch(/^3\.\s*$/m);
    expect(result.markdown).not.toMatch(/^7\.\s*$/m);
  });

  it("retains consecutive page labels attached to one heading", () => {
    const result = epubConverter.normalizePandocMarkdown(
      `# <span aria-label="page vi" role="doc-pagebreak"></span><span aria-label="page vii" role="doc-pagebreak"></span>Introduction`,
      new Map(),
      SETTINGS
    );

    expect(result.markdown).toContain("Page vi");
    expect(result.markdown).toContain("Page vii");
    expect(result.markdown).toContain("# Introduction");
  });
});
