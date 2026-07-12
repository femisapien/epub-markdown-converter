import fs from "node:fs/promises";
import path from "node:path";
import JSZip from "jszip";

const manifest = JSON.parse(await fs.readFile("manifest.json", "utf8"));
const releaseDir = "release";
const zip = new JSZip();
for (const file of ["main.js", "manifest.json", "styles.css", "README.md", "docs/BRAT_INSTALLATION.md", "LICENSE"]) {
  zip.file(file, await fs.readFile(file));
}
await fs.mkdir(releaseDir, { recursive: true });
const output = path.join(releaseDir, `${manifest.id}-${manifest.version}.zip`);
await fs.writeFile(output, await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" }));
console.log(`Created ${output}`);

const sourceZip = new JSZip();
const sourceFiles = [
  ".github/workflows/release.yml",
  ".gitignore",
  "CHANGELOG.md",
  "CONTRIBUTING.md",
  "docs/BRAT_INSTALLATION.md",
  "LICENSE",
  "README.md",
  "esbuild.config.mjs",
  "eslint.config.mjs",
  "manifest.json",
  "package-lock.json",
  "package.json",
  "scripts/package-release.mjs",
  "src/confirm-modal.ts",
  "src/epub-converter.ts",
  "src/main.ts",
  "src/node-pandoc-runtime.ts",
  "src/path-utils.ts",
  "src/settings.ts",
  "src/types.ts",
  "src/types/turndown-plugin-gfm.d.ts",
  "styles.css",
  "tests/epub-converter.test.ts",
  "tests/command-entrypoints.test.ts",
  "tests/pandoc-converter.test.ts",
  "tsconfig.json",
  "versions.json"
];
for (const file of sourceFiles) sourceZip.file(file, await fs.readFile(file));
const sourceOutput = path.join(releaseDir, `${manifest.id}-${manifest.version}-source.zip`);
await fs.writeFile(sourceOutput, await sourceZip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" }));
console.log(`Created ${sourceOutput}`);
