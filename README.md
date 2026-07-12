# EPUB Markdown Converter

Convert an EPUB into a single Markdown note and an `assets` folder, entirely locally. Version 1.1 uses Pandoc as its preferred high-fidelity engine and retains the original JavaScript converter as a fallback. It uses no artificial intelligence (AI), application programming interface (API), cloud upload, account, Python service, or paid subscription.

Pandoc is free and open source. Install it from [pandoc.org](https://pandoc.org/installing.html) for the best handling of complex tables, figures, and real-world EPUB markup. On Windows, the plugin automatically checks the normal Pandoc installation paths; a custom executable path can also be set in the plugin settings.

## What it creates

Converting `My Book.epub` next to your notes creates:

```text
My Book/
├── assets/
│   ├── cover.jpg
│   ├── figure-1.png
│   └── chart.svg
├── My Book.md
└── My Book.epub       # when “Move into book folder” is selected
```

The output follows the same one-document pattern commonly used by PDF-to-Markdown plugins:

```markdown
# Chapter 1

Book text…

![Forecast chart](assets/forecast.png)

| Model | Error |
| --- | ---: |
| A | 1.2 |

Page 12

---
```

## Why this method is free and accurate

An EPUB is normally a ZIP container holding structured XHTML, metadata, styles, and media. Reading that structure directly is more accurate than taking screenshots and applying optical character recognition (OCR): the original Unicode text, headings, links, lists, tables, alternative text, and images are already present. Everything is processed locally in memory with JSZip and converted with Turndown plus GitHub Flavored Markdown table rules.

The plugin extracts every image declared by the EPUB package, rewrites document references to `assets/...`, converts inline Scalable Vector Graphics (SVG) charts into standalone SVG assets, and turns inline CSS background images into normal Markdown images where possible.

## Installation

Three installation methods are supported:

1. **BRAT** — recommended while the plugin is being tested before acceptance into Obsidian's Community Plugins directory.
2. **Ready-built ZIP** — manual installation without GitHub or BRAT.
3. **Source build** — for developers who want to inspect or modify the code.

### Install with BRAT

Beta Reviewers Auto-update Tester (BRAT) installs the compiled plugin from GitHub Releases and can keep it updated automatically.

GitHub repository:

<https://github.com/femisapien/epub-markdown-converter>

If BRAT is already installed and enabled, use the one-click installer:

[Install EPUB Markdown Converter with BRAT](obsidian://brat?plugin=femisapien/epub-markdown-converter)

Obsidian will open BRAT's installation dialog. Review the repository and release information, then confirm **Add Plugin**.

Quick installation after the GitHub repository and its first release exist:

1. In Obsidian, open **Settings → Community plugins → Browse**.
2. Search for **BRAT**, install it, and enable it.
3. Open the Command Palette.
4. Run **BRAT: Add a beta plugin for testing**.
5. Paste `https://github.com/femisapien/epub-markdown-converter`.
6. Select the latest release and click **Add Plugin**.
7. After BRAT confirms installation, open **Settings → Community plugins**.
8. Refresh the installed-plugin list if necessary.
9. Find **EPUB Markdown Converter** and enable it.

The complete guide—including latest versus frozen releases, updates, reinstallation, removal, troubleshooting, private repositories, and the maintainer release procedure—is in [BRAT installation and publishing guide](docs/BRAT_INSTALLATION.md).

### Ready-built release

1. Download `epub-markdown-converter-1.1.1.zip` (the ZIP without `-source`).
2. Extract it into `<your-vault>/.obsidian/plugins/epub-markdown-converter/`.
3. Confirm that the folder directly contains `main.js`, `manifest.json`, and `styles.css`.
4. In Obsidian, open **Settings → Community plugins**, reload installed plugins if needed, and enable **EPUB Markdown Converter**.

### Build from source

Requirements: a current Node.js Long-Term Support (LTS) release and npm.

```bash
npm install
npm test
npm run build
```

Copy `main.js`, `manifest.json`, and `styles.css` into the plugin folder shown above. Run `npm run package` to create both an installable ZIP and a complete GitHub source ZIP under `release/`.

## Usage

There are two entry points:

1. In Obsidian's file explorer, right-click any `.epub` file and select **Convert EPUB to Markdown**.
2. Open the Command Palette and run **EPUB Markdown Converter: Convert EPUB to Markdown…**. If an EPUB is active, conversion starts immediately; otherwise, choose one from the searchable vault-wide EPUB list.

A persistent notice reports progress. The original EPUB is moved or deleted only after Markdown and all assets have been written successfully.

For best results, leave **Conversion engine** set to **Auto (Pandoc preferred)**. The completion notice identifies which engine produced the file.

## Settings

| Setting | Default | Behavior |
| --- | --- | --- |
| Conversion engine | Auto | Prefers Pandoc and falls back to the built-in converter; either engine can be forced explicitly. |
| Pandoc executable path | Automatic | Optionally specifies the full Pandoc executable path when automatic detection is insufficient. |
| Page separators | On | Adds `---` after every page label. |
| Page-label style | Plain text | Writes labels as plain text, bold text, or an HTML comment. |
| Original EPUB after conversion | Move | Keeps the file where it is, moves it into the root folder, or deletes it after success. |
| Confirm before deletion | On | Requires explicit confirmation whenever deletion is configured. |
| Write EPUB metadata | On | Writes available title, authors, language, identifier, publisher, source filename, and conversion time as YAML frontmatter. |
| Overwrite generated files | Off | Allows a repeated conversion to replace matching Markdown/assets. Never overwrites the original EPUB. |
| Open Markdown after conversion | On | Opens the converted note when processing finishes. |

## Pagination: an important distinction

EPUB is usually reflowable: its page count changes with screen size, font, and reader settings. Therefore many EPUBs have no objective page numbers.

The converter uses the following evidence hierarchy:

1. EPUB 3 navigation `page-list` labels.
2. EPUB 3 `epub:type="pagebreak"` or Digital Publishing Accessibility (DPUB-ARIA) `role="doc-pagebreak"` labels.
3. EPUB 2 NCX `pageList` labels.
4. When none exists, one numbered logical page per reading-order section, explicitly rendered as `Page N (generated)`.

The fourth case satisfies navigation and separation without falsely presenting generated section numbers as verified print-page numbers. Horizontal rules are optional; page labels are always present.

## What is preserved

- Reading order from the EPUB spine.
- Headings, paragraphs, emphasis, strong text, quotations, lists, links, code, and horizontal rules.
- Tables as GitHub Flavored Markdown tables.
- Raster images, WebP/AVIF images, declared SVG files, inline SVG charts, image alternative text, and common inline background images.
- MathML as embedded HTML when present.
- Available Dublin Core metadata in optional YAML frontmatter.

## Known limits

- Digital Rights Management (DRM)-protected reading-order content cannot be decrypted by this plugin.
- An image-only/scanned EPUB has no hidden text to extract. Its page images are preserved, but this version does not run OCR on them. Adding browser-based OCR would greatly increase plugin size and can be materially less accurate than the original EPUB text.
- Complex CSS layouts cannot be represented exactly in Markdown. The converter prioritizes semantic reading order and content.
- Markdown has no native row-span or column-span syntax. Simple tables become Markdown tables; unusually complex tables may be simplified by the HTML-to-Markdown engine.
- The built-in fallback is less reliable than Pandoc for XHTML parsed as XML, especially for complex tables and figures. Prefer Pandoc for production conversions.
- Remote images remain remote links; embedded and packaged images are copied locally.
- EPUBs vary widely. Malformed package XML, missing spine resources, or nonstandard encryption may produce an actionable error instead of partial invented content.

## Privacy and cost

- Network requests during conversion: none.
- API keys: none.
- File uploads: none.
- Telemetry: none.
- Recurring cost: none.
- External executables: Pandoc when the preferred or required engine is selected; no executable is used by the built-in fallback.

Pandoc receives the selected EPUB through a temporary local directory, writes Markdown and referenced media there, and the plugin removes that directory after importing the results into the vault. No conversion content is transmitted over the network.

## Development and tests

The conversion engines are isolated in `src/epub-converter.ts` and `src/node-pandoc-runtime.ts`. Automated tests build synthetic EPUB 3 containers and Pandoc-output fixtures in memory and verify:

- semantic page-list labels and generated fallback labels;
- Markdown tables;
- packaged image extraction and URL rewriting;
- preservation of unreferenced package images;
- inline SVG chart extraction;
- page separator behavior.
- Pandoc chart normalization and media-path rewriting;
- Pandoc executable discovery and fallback;
- temporary workspace cleanup.

Useful commands:

```bash
npm run dev       # watch and rebuild main.js
npm test          # run the conversion tests
npm run build     # type-check and production bundle
npm run package   # test/build and make an installable ZIP
```

## Publishing to the Obsidian community directory

1. Replace the author fields if the public author identity or URL should differ.
2. Push the repository to GitHub.
3. Tag the release with the exact manifest version, for example `1.1.1` (no leading `v`).
4. Attach `main.js`, `manifest.json`, and `styles.css` to the GitHub release. The included workflow does this automatically.
5. Submit the repository through Obsidian's official plugin-submission process.

Before submission, beta testers can install releases through BRAT. See [BRAT installation and publishing guide](docs/BRAT_INSTALLATION.md).

For later releases, update `version` in `manifest.json`, `package.json`, and `versions.json`, then create the matching tag.

## License

[MIT](LICENSE)
