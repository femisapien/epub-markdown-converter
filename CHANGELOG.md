# Changelog

## 1.1.1 - 2026-07-12

- Keep prose paragraphs and numbered-list items intact when semantic EPUB page markers occur inside them.
- Relocate page labels to Markdown block boundaries instead of splitting sentences or stripping cross-page formatting.
- Remove duplicated publisher list numerals adjacent to page markers without changing ordinary list content.
- Preserve consecutive semantic page labels for blank or collapsed print pages.
- Add regression coverage for inline sentence markers, numbered-list markers, and consecutive page labels.

## 1.1.0 - 2026-07-12

- Add a Pandoc-first desktop conversion engine for substantially better table and figure fidelity.
- Automatically detect Pandoc on Windows or accept a configured executable path.
- Retain the built-in JavaScript converter as an automatic or explicitly selectable fallback.
- Normalize Pandoc media paths into the generated `assets` folder and convert raw chart HTML into Markdown images.
- Convert Pandoc EPUB page-break spans into the plugin's existing page labels and optional separators.
- Add regression coverage for charts, tables, executable discovery, media collection, metadata, and cleanup.

## 1.0.1 - 2026-07-12

- Keep the conversion command visible even when the active file is not an EPUB.
- Open a searchable vault-wide EPUB selector when no EPUB is active.
- Retain the core Obsidian file-explorer context-menu action.

## 1.0.0 - 2026-07-12

- Initial local EPUB-to-Markdown conversion.
- One root folder, one Markdown file, and an `assets` subfolder.
- Semantic EPUB 2/3 page labels with honest generated fallbacks.
- Image, inline SVG, MathML, and Markdown table preservation.
- Command Palette and file-explorer context-menu actions.
- Keep, move, or confirmed-delete source-file policies.
- Metadata, overwrite, separator, label-style, and open-after-conversion settings.
- BRAT installation support, semantic prerelease workflow, and detailed user/maintainer documentation.
