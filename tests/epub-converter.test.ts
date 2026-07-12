// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import JSZip from "jszip";
import { convertEpub } from "../src/epub-converter";
import type { ConverterSettings } from "../src/types";

const TEST_SETTINGS: ConverterSettings = {
  addHorizontalRules: true,
  pageLabelStyle: "plain",
  sourceAction: "move",
  writeMetadata: true,
  overwriteExisting: false,
  openAfterConversion: true,
  confirmBeforeDelete: true,
  conversionEngine: "built-in",
  pandocPath: ""
};

async function makeEpub(options: { semanticPages: boolean }): Promise<ArrayBuffer> {
  const zip = new JSZip();
  zip.file("mimetype", "application/epub+zip");
  zip.file(
    "META-INF/container.xml",
    `<?xml version="1.0"?>
    <container xmlns="urn:oasis:names:tc:opendocument:xmlns:container" version="1.0">
      <rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles>
    </container>`
  );
  zip.file(
    "OEBPS/content.opf",
    `<?xml version="1.0"?>
    <package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="book-id">
      <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
        <dc:identifier id="book-id">urn:test:book</dc:identifier>
        <dc:title>Test Book</dc:title><dc:creator>Test Author</dc:creator><dc:language>en</dc:language>
      </metadata>
      <manifest>
        <item id="chapter" href="text/chapter.xhtml" media-type="application/xhtml+xml"/>
        <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
        <item id="chart" href="images/chart.png" media-type="image/png"/>
        <item id="unused" href="images/cover.jpg" media-type="image/jpeg"/>
      </manifest>
      <spine><itemref idref="chapter"/></spine>
    </package>`
  );
  zip.file(
    "OEBPS/nav.xhtml",
    `<?xml version="1.0"?>
    <html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><body>
      ${
        options.semanticPages
          ? '<nav epub:type="page-list"><ol><li><a href="text/chapter.xhtml#page1">1</a></li><li><a href="text/chapter.xhtml#page2">2</a></li></ol></nav>'
          : ""
      }
    </body></html>`
  );
  zip.file(
    "OEBPS/text/chapter.xhtml",
    `<?xml version="1.0"?>
    <html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xmlns:svg="http://www.w3.org/2000/svg"><body>
      <h1 id="page1">Chapter One</h1>
      <p>First page text.</p>
      <img src="../images/chart.png" alt="Forecast chart"/>
      <table><thead><tr><th>Model</th><th>MAE</th></tr></thead><tbody><tr><td>A</td><td>1.2</td></tr></tbody></table>
      ${options.semanticPages ? '<span id="page2" epub:type="pagebreak" title="2"></span>' : ""}
      <h2>Results</h2><p>Second page text.</p>
      <svg:svg aria-label="Inline plot" width="10" height="10"><svg:circle cx="5" cy="5" r="4"/></svg:svg>
    </body></html>`
  );
  zip.file("OEBPS/images/chart.png", new Uint8Array([137, 80, 78, 71]));
  zip.file("OEBPS/images/cover.jpg", new Uint8Array([255, 216, 255, 217]));
  return zip.generateAsync({ type: "arraybuffer", compression: "DEFLATE" });
}

describe("convertEpub", () => {
  it("uses semantic page labels and preserves tables and image assets", async () => {
    const result = await convertEpub(await makeEpub({ semanticPages: true }), "Test Book.epub", TEST_SETTINGS);

    expect(result.metadata.title).toBe("Test Book");
    expect(result.usedSemanticPageNumbers).toBe(true);
    expect(result.markdown).toContain("# Chapter One");
    expect(result.markdown).toContain("![Forecast chart](assets/chart.png)");
    expect(result.markdown).toMatch(/\| Model\s+\| MAE\s+\|/);
    expect(result.markdown).toContain("Page 1\n\n---");
    expect(result.markdown).toContain("Page 2\n\n---");
    expect(result.assets.map((asset) => asset.outputName)).toEqual(
      expect.arrayContaining(["chart.png", "cover.jpg", expect.stringMatching(/^inline-chart-.*\.svg$/)])
    );
  });

  it("labels generated logical pages honestly when print pages do not exist", async () => {
    const result = await convertEpub(await makeEpub({ semanticPages: false }), "No Pages.epub", {
      ...TEST_SETTINGS,
      addHorizontalRules: false,
      writeMetadata: false
    });

    expect(result.usedSemanticPageNumbers).toBe(false);
    expect(result.pageCount).toBe(1);
    expect(result.markdown).toContain("Page 1 (generated)");
    expect(result.warnings.some((warning) => warning.code === "generated-pages")).toBe(true);
  });
});
