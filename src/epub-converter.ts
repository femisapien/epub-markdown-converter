import JSZip from "jszip";
import TurndownService from "turndown";
import { gfm } from "turndown-plugin-gfm";
import type {
  BookMetadata,
  ConvertedAsset,
  ConverterSettings,
  ConversionResult,
  ConversionWarning
} from "./types";
import {
  basenameInternal,
  dirnameInternal,
  normalizeInternalPath,
  resolveInternalPath,
  safeVaultName,
  yamlString
} from "./path-utils";

const EPUB_NS = "http://www.idpf.org/2007/ops";
const XLINK_NS = "http://www.w3.org/1999/xlink";
const PAGE_TOKEN = "@@EPUB_PAGE:";

interface ManifestItem {
  id: string;
  path: string;
  mediaType: string;
  properties: string[];
}

interface PageTarget {
  fragment: string;
  label: string;
}

interface PageChunk {
  label: string;
  markdown: string;
  semantic: boolean;
}

function parseXml(xml: string, path: string): Document {
  const document = new DOMParser().parseFromString(xml, "application/xml");
  const error = Array.from(document.getElementsByTagName("parsererror"))[0];
  if (error) throw new Error(`Invalid XML in ${path}: ${error.textContent ?? "parse error"}`);
  return document;
}

function parseXhtml(markup: string, path: string): Document {
  const xmlDocument = new DOMParser().parseFromString(markup, "application/xml");
  if (!xmlDocument.getElementsByTagName("parsererror").length) return xmlDocument;
  // Some real-world EPUBs claim XHTML but contain HTML named entities or other
  // recoverable HTML syntax. Browser HTML parsing preserves their content.
  const htmlDocument = new DOMParser().parseFromString(markup, "text/html");
  if (htmlDocument.body) return htmlDocument;
  throw new Error(`Invalid XHTML in ${path}`);
}

function elementsByLocalName(root: Document | Element, name: string): Element[] {
  // Filtering localName is more tolerant of EPUBs that omit or misuse XML namespaces.
  return Array.from(root.getElementsByTagName("*")).filter(
    (element) => element.localName.toLocaleLowerCase() === name.toLocaleLowerCase()
  );
}

function firstText(root: Document | Element, localName: string): string | undefined {
  const text = elementsByLocalName(root, localName)[0]?.textContent?.trim();
  return text || undefined;
}

function allText(root: Document | Element, localName: string): string[] {
  return elementsByLocalName(root, localName)
    .map((element) => element.textContent?.trim() ?? "")
    .filter(Boolean);
}

function epubType(element: Element): string {
  return element.getAttributeNS(EPUB_NS, "type") || element.getAttribute("epub:type") || "";
}

function extensionForMediaType(mediaType: string): string {
  const extensions: Record<string, string> = {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/gif": ".gif",
    "image/svg+xml": ".svg",
    "image/webp": ".webp",
    "image/avif": ".avif",
    "image/bmp": ".bmp"
  };
  return extensions[mediaType.toLowerCase()] ?? ".bin";
}

function uniqueAssetName(originalName: string, mediaType: string, used: Set<string>): string {
  const decoded = decodeURIComponent(originalName);
  const fallback = `asset${extensionForMediaType(mediaType)}`;
  const safe = safeVaultName(decoded, fallback);
  const dot = safe.lastIndexOf(".");
  const stem = dot > 0 ? safe.slice(0, dot) : safe;
  const extension = dot > 0 ? safe.slice(dot) : extensionForMediaType(mediaType);
  let candidate = `${stem}${extension}`;
  let suffix = 2;
  while (used.has(candidate.toLocaleLowerCase())) candidate = `${stem}_${suffix++}${extension}`;
  used.add(candidate.toLocaleLowerCase());
  return candidate;
}

function metadataFromPackage(packageDocument: Document, sourceName: string): BookMetadata {
  return {
    title: firstText(packageDocument, "title") ?? sourceName.replace(/\.epub$/i, ""),
    creators: allText(packageDocument, "creator"),
    language: firstText(packageDocument, "language"),
    identifier: firstText(packageDocument, "identifier"),
    publisher: firstText(packageDocument, "publisher")
  };
}

async function collectPageTargets(
  zip: JSZip,
  manifest: Map<string, ManifestItem>
): Promise<Map<string, PageTarget[]>> {
  const targets = new Map<string, PageTarget[]>();
  const addTarget = (basePath: string, href: string, label: string): void => {
    const [hrefPath = "", rawFragment = ""] = href.split("#", 2);
    const targetPath = hrefPath ? resolveInternalPath(basePath, hrefPath) : normalizeInternalPath(basePath);
    const list = targets.get(targetPath) ?? [];
    list.push({ fragment: decodeURIComponent(rawFragment), label: label.trim() });
    targets.set(targetPath, list);
  };

  const navItem = Array.from(manifest.values()).find((item) => item.properties.includes("nav"));
  if (navItem) {
    const navXml = await zip.file(navItem.path)?.async("string");
    if (navXml) {
      const document = parseXhtml(navXml, navItem.path);
      const pageNav = elementsByLocalName(document, "nav").find((nav) =>
        epubType(nav).split(/\s+/).includes("page-list")
      );
      if (pageNav) {
        for (const anchor of elementsByLocalName(pageNav, "a")) {
          const href = anchor.getAttribute("href");
          const label = anchor.textContent?.trim();
          if (href && label) addTarget(navItem.path, href, label);
        }
      }
    }
  }

  const ncxItem = Array.from(manifest.values()).find(
    (item) => item.mediaType === "application/x-dtbncx+xml"
  );
  if (ncxItem) {
    const ncxXml = await zip.file(ncxItem.path)?.async("string");
    if (ncxXml) {
      const document = parseXml(ncxXml, ncxItem.path);
      const pageList = elementsByLocalName(document, "pageList")[0];
      if (pageList) {
        for (const target of elementsByLocalName(pageList, "pageTarget")) {
          const href = elementsByLocalName(target, "content")[0]?.getAttribute("src");
          const label = firstText(target, "text") ?? target.getAttribute("value");
          if (href && label) addTarget(ncxItem.path, href, label);
        }
      }
    }
  }
  return targets;
}

function pageBreakLabel(element: Element): string | undefined {
  const type = epubType(element).split(/\s+/);
  const role = (element.getAttribute("role") ?? "").split(/\s+/);
  if (!type.includes("pagebreak") && !role.includes("doc-pagebreak")) return undefined;
  return (
    element.getAttribute("aria-label") ??
    element.getAttribute("title") ??
    element.textContent?.trim() ??
    element.getAttribute("id") ??
    undefined
  );
}

function insertPageMarkers(document: Document, targets: PageTarget[]): boolean {
  let inserted = false;
  const marked = new Set<Element>();
  const addMarkerBefore = (element: Element, label: string): void => {
    const marker = document.createElement("span");
    marker.setAttribute("data-epub-page-label", label);
    // Turndown short-circuits completely blank elements before custom rules run.
    marker.textContent = label;
    element.parentNode?.insertBefore(marker, element);
  };
  for (const target of targets) {
    const element = target.fragment
      ? document.getElementById(target.fragment) ??
        Array.from(document.querySelectorAll("[id]")).find((candidate) => candidate.getAttribute("id") === target.fragment)
      : document.body ?? elementsByLocalName(document, "body")[0];
    if (!element || marked.has(element)) continue;
    if (element.parentNode) addMarkerBefore(element, target.label);
    else element.insertBefore(document.createElement("span"), element.firstChild);
    marked.add(element);
    inserted = true;
  }
  for (const element of Array.from(document.querySelectorAll("*"))) {
    const label = pageBreakLabel(element);
    if (label && !marked.has(element)) {
      addMarkerBefore(element, label);
      marked.add(element);
      inserted = true;
    }
  }
  return inserted;
}

function dataUriAsset(
  uri: string,
  assets: ConvertedAsset[],
  usedNames: Set<string>,
  sequence: number
): ConvertedAsset | undefined {
  const match = /^data:([^;,]+);base64,(.+)$/i.exec(uri);
  if (!match?.[1] || !match[2]) return undefined;
  try {
    const mediaType = match[1];
    const binary = atob(match[2].replace(/\s/g, ""));
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index);
    const outputName = uniqueAssetName(`embedded-${sequence}${extensionForMediaType(mediaType)}`, mediaType, usedNames);
    const asset = { outputName, mediaType, data: bytes.buffer };
    assets.push(asset);
    return asset;
  } catch {
    return undefined;
  }
}

function isExternalReference(reference: string): boolean {
  return /^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(reference);
}

function rewriteResources(
  document: Document,
  contentPath: string,
  assetPaths: Map<string, string>,
  assets: ConvertedAsset[],
  usedNames: Set<string>
): void {
  let embeddedSequence = assets.length + 1;
  const rewrite = (reference: string): string => {
    if (reference.startsWith("data:")) {
      const asset = dataUriAsset(reference, assets, usedNames, embeddedSequence++);
      return asset ? `assets/${asset.outputName}` : reference;
    }
    if (isExternalReference(reference)) return reference;
    const [rawPath = "", fragment = ""] = reference.split("#", 2);
    const resolved = resolveInternalPath(contentPath, rawPath);
    const output = assetPaths.get(resolved);
    return output ? `assets/${output}${fragment ? `#${fragment}` : ""}` : reference;
  };

  for (const element of Array.from(document.querySelectorAll("img, input[type='image']"))) {
    const source = element.getAttribute("src");
    if (source) element.setAttribute("src", rewrite(source));
  }
  for (const element of elementsByLocalName(document, "image")) {
    const source = element.getAttribute("href") ?? element.getAttributeNS(XLINK_NS, "href");
    if (source) {
      element.setAttribute("href", rewrite(source));
      element.removeAttributeNS(XLINK_NS, "href");
    }
  }
  for (const element of Array.from(document.querySelectorAll("object[data]"))) {
    const source = element.getAttribute("data");
    if (source) element.setAttribute("data", rewrite(source));
  }

  // CSS background images are otherwise lost when HTML becomes Markdown.
  for (const element of Array.from(document.querySelectorAll("[style*='url']"))) {
    const style = element.getAttribute("style") ?? "";
    const match = /url\(\s*(['"]?)(.*?)\1\s*\)/i.exec(style);
    if (!match?.[2]) continue;
    const image = document.createElement("img");
    image.setAttribute("src", rewrite(match[2]));
    image.setAttribute("alt", element.getAttribute("aria-label") ?? "Background image");
    element.insertBefore(image, element.firstChild);
  }

  // Inline SVG charts survive as standalone SVG assets and normal Markdown images.
  for (const svg of elementsByLocalName(document, "svg")) {
    if (!svg.parentNode) continue;
    const serialized = new XMLSerializer().serializeToString(svg);
    const bytes = new TextEncoder().encode(serialized);
    const outputName = uniqueAssetName(`inline-chart-${embeddedSequence++}.svg`, "image/svg+xml", usedNames);
    assets.push({ outputName, mediaType: "image/svg+xml", data: bytes.buffer });
    const image = document.createElement("img");
    image.setAttribute("src", `assets/${outputName}`);
    image.setAttribute("alt", svg.getAttribute("aria-label") ?? svg.getAttribute("title") ?? "Figure");
    svg.parentNode.replaceChild(image, svg);
  }
}

function createTurndown(): TurndownService {
  const service = new TurndownService({
    headingStyle: "atx",
    hr: "---",
    bulletListMarker: "-",
    codeBlockStyle: "fenced",
    emDelimiter: "*",
    strongDelimiter: "**"
  });
  service.use(gfm);
  service.addRule("epubPageMarker", {
    filter: (node) => node instanceof Element && node.hasAttribute("data-epub-page-label"),
    replacement: (_content, node) => {
      const label = (node as Element).getAttribute("data-epub-page-label") ?? "";
      return `\n\n${PAGE_TOKEN}${encodeURIComponent(label)}@@\n\n`;
    }
  });
  service.addRule("objectAsImage", {
    filter: (node) => node.nodeName === "OBJECT" && Boolean((node as Element).getAttribute("data")),
    replacement: (content, node) => {
      const element = node as Element;
      const source = element.getAttribute("data") ?? "";
      const alt = element.getAttribute("aria-label") ?? content.trim() ?? "Embedded object";
      return `\n\n![${alt.split("[").join("").split("]").join("")}](${source})\n\n`;
    }
  });
  service.addRule("preserveMathML", {
    filter: (node) => node.nodeName.toLowerCase() === "math",
    replacement: (_content, node) => new XMLSerializer().serializeToString(node)
  });
  return service;
}

function cleanMarkdown(markdown: string): string {
  return markdown
    .replace(/\u00a0/g, " ")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function htmlAttribute(attributes: string, name: string): string | undefined {
  const match = new RegExp(`(?:^|\\s)${name}\\s*=\\s*(["'])(.*?)\\1`, "i").exec(attributes);
  return match?.[2];
}

/**
 * Move page tokens out of Markdown blocks before chunking.
 *
 * Pandoc uses --wrap=none, so prose paragraphs, headings, list items, and table
 * rows each occupy one physical line. Moving a token to a line boundary keeps
 * the complete Markdown block intact. List items always move forward as a
 * whole; other blocks move to the nearer boundary to minimize pagination drift.
 */
function relocatePandocPageTokens(markdown: string): string {
  return markdown
    .split("\n")
    .map((line) => {
      const pattern = /@@EPUB_PAGE:[^@]*@@/g;
      const markers: Array<{ token: string; index: number }> = [];
      let match: RegExpExecArray | null;
      while ((match = pattern.exec(line)) !== null) markers.push({ token: match[0], index: match.index });
      if (!markers.length) return line;

      let content = line.replace(/@@EPUB_PAGE:[^@]*@@/g, "");
      const listPrefix = /^(\s*)(\d+)\.\s+/.exec(content);
      if (listPrefix) {
        const prefix = listPrefix[0];
        const number = listPrefix[2] ?? "";
        const remainder = content.slice(prefix.length);
        // Some publisher XHTML repeats the visible numeral immediately after
        // the semantic page marker (for example `7. <marker>7**Title**`).
        content = remainder.startsWith(`${number}**`) ? `${prefix}${remainder.slice(number.length)}` : content;
        return `${markers.map((marker) => marker.token).join("\n")}\n${content}`;
      }

      const markerText = markers.map((marker) => marker.token).join("\n");
      const firstIndex = markers[0]?.index ?? 0;
      const finalMarker = markers[markers.length - 1];
      const finalEnd = finalMarker ? finalMarker.index + finalMarker.token.length : firstIndex;
      const placeBefore = markers.length > 1 || firstIndex <= line.length - finalEnd;
      if (!content) return markerText;
      return placeBefore ? `${markerText}\n${content}` : `${content}\n${markerText}`;
    })
    .join("\n");
}

/**
 * Convert Pandoc's EPUB Markdown into the plugin's stable output conventions.
 *
 * Pandoc intentionally preserves some figure wrappers as raw HTML. Obsidian can
 * render that HTML, but normal Markdown images are more portable and make asset
 * references easier to validate. EPUB page-break spans are also translated into
 * the same page labels and separators used by the built-in converter.
 */
export function normalizePandocMarkdown(
  source: string,
  mediaPaths: Map<string, string>,
  settings: ConverterSettings
): { markdown: string; pageCount: number } {
  let markdown = source;

  // Pandoc may emit both Markdown image destinations and raw HTML src values.
  // Replace the exact paths before converting any raw <img> elements.
  for (const [pandocPath, outputName] of mediaPaths) {
    markdown = markdown.split(pandocPath).join(`assets/${outputName}`);
    markdown = markdown.split(pandocPath.split("/").join("\\")).join(`assets/${outputName}`);
  }

  markdown = markdown.replace(/<span\b([^>]*)>\s*<\/span>/gi, (complete, attributes: string) => {
    const role = htmlAttribute(attributes, "role") ?? "";
    if (!role.split(/\s+/).includes("doc-pagebreak")) return complete;
    const rawLabel =
      htmlAttribute(attributes, "aria-label") ??
      htmlAttribute(attributes, "title") ??
      htmlAttribute(attributes, "id") ??
      "";
    const label = rawLabel.replace(/^page\s+/i, "").trim();
    return label ? `${PAGE_TOKEN}${encodeURIComponent(label)}@@` : "";
  });

  markdown = relocatePandocPageTokens(markdown);

  markdown = markdown.replace(/<img\b([^>]*)\/?\s*>/gi, (_complete, attributes: string) => {
    const sourcePath = htmlAttribute(attributes, "src") ?? "";
    if (!sourcePath) return "";
    const alt = (htmlAttribute(attributes, "alt") ?? "Image").split("[").join("").split("]").join("");
    return `![${alt}](${sourcePath})`;
  });

  // Remove Pandoc's now-redundant figure div when it contains only one image.
  markdown = markdown.replace(/<div\b[^>]*>\s*(!\[[^\n]*\]\([^\n]+\))\s*<\/div>/gi, "$1");

  let generatedPage = 0;
  const chunks = chunksFromMarkdown(markdown, markdown.includes(PAGE_TOKEN), () => `${++generatedPage} (generated)`);
  return {
    markdown: `${chunks.map((chunk) => `${chunk.markdown}\n\n${pageFooter(chunk.label, settings)}`).join("\n\n")}\n`,
    pageCount: chunks.length
  };
}

/** Return Pandoc launch candidates in deterministic preference order. */
export function pandocExecutableCandidates(
  configuredPath: string,
  environment: Record<string, string | undefined>,
  platform: string
): string[] {
  const candidates: string[] = [];
  if (configuredPath.trim()) candidates.push(configuredPath.trim());
  if (platform === "win32") {
    candidates.push("C:\\Program Files\\Pandoc\\pandoc.exe");
    if (environment.LOCALAPPDATA) candidates.push(`${environment.LOCALAPPDATA}\\Pandoc\\pandoc.exe`);
  }
  candidates.push("pandoc");
  return candidates.filter((candidate, index) => candidates.indexOf(candidate) === index);
}

export interface PandocRuntime {
  platform: string;
  environment: Record<string, string | undefined>;
  createWorkspace(): Promise<string>;
  createDirectory(path: string): Promise<void>;
  writeBinary(path: string, data: ArrayBuffer): Promise<void>;
  readText(path: string): Promise<string>;
  run(executable: string, args: string[], cwd: string): Promise<void>;
  collectMedia(root: string): Promise<Array<{ relativePath: string; mediaType: string; data: ArrayBuffer }>>;
  cleanup(path: string): Promise<void>;
}

/** Run the higher-fidelity Pandoc backend through an injected desktop runtime. */
export async function convertEpubWithPandoc(
  epubData: ArrayBuffer,
  sourceName: string,
  baseResult: ConversionResult,
  settings: ConverterSettings,
  configuredPath: string,
  runtime: PandocRuntime
): Promise<ConversionResult> {
  const workspace = await runtime.createWorkspace();
  try {
    const candidates = pandocExecutableCandidates(configuredPath, runtime.environment, runtime.platform);
    let executable: string | undefined;
    for (const candidate of candidates) {
      try {
        await runtime.run(candidate, ["--version"], workspace);
        executable = candidate;
        break;
      } catch {
        // Continue to the next explicit or automatically discovered location.
      }
    }
    if (!executable) {
      throw new Error(
        `Pandoc was not found. Install Pandoc or set its executable path in EPUB Markdown Converter settings (${sourceName}).`
      );
    }

    const inputPath = `${workspace}/source.epub`;
    const outputPath = `${workspace}/book.md`;
    const mediaRoot = `${workspace}/media`;
    await runtime.createDirectory(mediaRoot);
    await runtime.writeBinary(inputPath, epubData);
    await runtime.run(
      executable,
      ["source.epub", "-f", "epub", "-t", "gfm", "--wrap=none", "--extract-media=media", "-o", "book.md"],
      workspace
    );

    const media = await runtime.collectMedia(mediaRoot);
    const assets: ConvertedAsset[] = [];
    const usedNames = new Set<string>();
    const mediaPaths = new Map<string, string>();
    for (const file of media) {
      const relativePath = normalizeInternalPath(file.relativePath);
      const outputName = uniqueAssetName(basenameInternal(relativePath), file.mediaType, usedNames);
      assets.push({ outputName, mediaType: file.mediaType, data: file.data });
      mediaPaths.set(`media/${relativePath}`, outputName);
      mediaPaths.set(`${mediaRoot}/${relativePath}`, outputName);
      mediaPaths.set(`${mediaRoot.split("/").join("\\")}\\${relativePath.split("/").join("\\")}`, outputName);
    }

    const normalized = normalizePandocMarkdown(await runtime.readText(outputPath), mediaPaths, settings);
    const metadataPrefix = settings.writeMetadata
      ? /^---\n[\s\S]*?\n---\n\n/.exec(baseResult.markdown)?.[0] ?? ""
      : "";
    const usedSemanticPageNumbers = !normalized.markdown.includes("(generated)");
    return {
      markdown: `${metadataPrefix}${normalized.markdown}`,
      metadata: baseResult.metadata,
      assets,
      pageCount: normalized.pageCount,
      usedSemanticPageNumbers,
      warnings: baseResult.warnings
    };
  } finally {
    await runtime.cleanup(workspace);
  }
}

function chunksFromMarkdown(
  markdown: string,
  hasSemanticMarkers: boolean,
  nextGeneratedLabel: () => string
): PageChunk[] {
  if (!hasSemanticMarkers || !markdown.includes(PAGE_TOKEN)) {
    const cleaned = cleanMarkdown(markdown);
    return cleaned ? [{ label: nextGeneratedLabel(), markdown: cleaned, semantic: false }] : [];
  }
  const chunks: PageChunk[] = [];
  const tokenPattern = /@@EPUB_PAGE:([^@]*)@@/g;
  let cursor = 0;
  let currentLabel: string | undefined;
  let match: RegExpExecArray | null;
  while ((match = tokenPattern.exec(markdown)) !== null) {
    const content = cleanMarkdown(markdown.slice(cursor, match.index));
    if (content) {
      chunks.push({
        label: currentLabel ?? nextGeneratedLabel(),
        markdown: content,
        semantic: currentLabel !== undefined
      });
    } else if (currentLabel !== undefined) {
      // Consecutive page markers represent blank or collapsed print pages.
      // Preserve their labels instead of silently assigning all content to the
      // final marker in the sequence.
      chunks.push({ label: currentLabel, markdown: "", semantic: true });
    }
    currentLabel = decodeURIComponent(match[1] ?? "").trim() || nextGeneratedLabel();
    cursor = tokenPattern.lastIndex;
  }
  const tail = cleanMarkdown(markdown.slice(cursor));
  if (tail) {
    chunks.push({
      label: currentLabel ?? nextGeneratedLabel(),
      markdown: tail,
      semantic: currentLabel !== undefined
    });
  }
  return chunks;
}

function pageFooter(label: string, settings: ConverterSettings): string {
  const text = `Page ${label}`;
  const rendered =
    settings.pageLabelStyle === "bold"
      ? `**${text}**`
      : settings.pageLabelStyle === "comment"
        ? `<!-- ${text} -->`
        : text;
  return settings.addHorizontalRules ? `${rendered}\n\n---` : rendered;
}

function frontmatter(metadata: BookMetadata, sourceName: string): string {
  const lines = [
    "---",
    `title: ${yamlString(metadata.title)}`,
    `source_epub: ${yamlString(sourceName)}`,
    `converted_at: ${yamlString(new Date().toISOString())}`
  ];
  if (metadata.creators.length) lines.push(`authors: [${metadata.creators.map(yamlString).join(", ")}]`);
  if (metadata.language) lines.push(`language: ${yamlString(metadata.language)}`);
  if (metadata.identifier) lines.push(`identifier: ${yamlString(metadata.identifier)}`);
  if (metadata.publisher) lines.push(`publisher: ${yamlString(metadata.publisher)}`);
  lines.push("---");
  return lines.join("\n");
}

/**
 * Converts an EPUB entirely in memory. No network calls or native executables are used.
 * The caller writes the returned Markdown and binary assets through Obsidian's Vault API.
 */
export async function convertEpub(
  epubData: ArrayBuffer,
  sourceName: string,
  settings: ConverterSettings
): Promise<ConversionResult> {
  const zip = await JSZip.loadAsync(epubData);
  const containerXml = await zip.file("META-INF/container.xml")?.async("string");
  if (!containerXml) throw new Error("This file has no META-INF/container.xml and is not a valid EPUB container.");
  const container = parseXml(containerXml, "META-INF/container.xml");
  const packagePath = elementsByLocalName(container, "rootfile")[0]?.getAttribute("full-path");
  if (!packagePath) throw new Error("The EPUB container does not identify a package document.");
  const normalizedPackagePath = normalizeInternalPath(packagePath);
  const packageXml = await zip.file(normalizedPackagePath)?.async("string");
  if (!packageXml) throw new Error(`The EPUB package document is missing: ${normalizedPackagePath}`);
  const packageDocument = parseXml(packageXml, normalizedPackagePath);
  const metadata = metadataFromPackage(packageDocument, sourceName);
  const packageDirectory = dirnameInternal(normalizedPackagePath);

  const manifest = new Map<string, ManifestItem>();
  for (const item of elementsByLocalName(packageDocument, "item")) {
    const id = item.getAttribute("id");
    const href = item.getAttribute("href");
    if (!id || !href) continue;
    manifest.set(id, {
      id,
      path: normalizeInternalPath(`${packageDirectory}/${decodeURIComponent(href.split("#", 1)[0] ?? "")}`),
      mediaType: item.getAttribute("media-type") ?? "application/octet-stream",
      properties: (item.getAttribute("properties") ?? "").split(/\s+/).filter(Boolean)
    });
  }

  const spineIds = elementsByLocalName(packageDocument, "itemref")
    .map((item) => item.getAttribute("idref"))
    .filter((id): id is string => Boolean(id));
  const spine = spineIds.map((id) => manifest.get(id)).filter((item): item is ManifestItem => Boolean(item));
  if (!spine.length) throw new Error("The EPUB reading order (spine) is empty.");

  const warnings: ConversionWarning[] = [];
  const encryptionXml = await zip.file("META-INF/encryption.xml")?.async("string");
  if (encryptionXml) {
    const encrypted = parseXml(encryptionXml, "META-INF/encryption.xml");
    const encryptedPaths = elementsByLocalName(encrypted, "CipherReference")
      .map((element) => element.getAttribute("URI"))
      .filter((path): path is string => Boolean(path))
      .map(normalizeInternalPath);
    const protectedContent = spine.some((item) => encryptedPaths.includes(item.path));
    if (protectedContent) {
      warnings.push({
        code: "unsupported-encryption",
        message: "One or more reading-order documents are encrypted. DRM-protected content cannot be converted."
      });
    }
  }

  const assets: ConvertedAsset[] = [];
  const usedNames = new Set<string>();
  const assetPaths = new Map<string, string>();
  for (const item of manifest.values()) {
    if (!item.mediaType.startsWith("image/")) continue;
    const file = zip.file(item.path);
    if (!file) {
      warnings.push({ code: "missing-resource", message: `Image listed in the EPUB is missing: ${item.path}` });
      continue;
    }
    const outputName = uniqueAssetName(basenameInternal(item.path), item.mediaType, usedNames);
    assetPaths.set(item.path, outputName);
    assets.push({ outputName, mediaType: item.mediaType, data: await file.async("arraybuffer") });
  }

  const pageTargets = await collectPageTargets(zip, manifest);
  const turndown = createTurndown();
  const chunks: PageChunk[] = [];
  let generatedPage = 0;
  const nextGeneratedLabel = (): string => `${++generatedPage} (generated)`;

  for (const item of spine) {
    const xml = await zip.file(item.path)?.async("string");
    if (!xml) {
      warnings.push({ code: "missing-resource", message: `Reading-order document is missing: ${item.path}` });
      continue;
    }
    const document = parseXhtml(xml, item.path);
    rewriteResources(document, item.path, assetPaths, assets, usedNames);
    const hasSemanticMarkers = insertPageMarkers(document, pageTargets.get(item.path) ?? []);
    const body = document.body ?? elementsByLocalName(document, "body")[0];
    if (!body) continue;
    chunks.push(...chunksFromMarkdown(turndown.turndown(body), hasSemanticMarkers, nextGeneratedLabel));
  }

  if (!chunks.length) throw new Error("No readable XHTML content was found in the EPUB spine.");
  const usedSemanticPageNumbers = chunks.some((chunk) => chunk.semantic);
  if (chunks.some((chunk) => !chunk.semantic)) {
    warnings.push({
      code: "generated-pages",
      message:
        "The EPUB does not provide a complete print-page map. Labels marked '(generated)' identify logical EPUB sections, not verified print pages."
    });
  }

  const content = chunks.map((chunk) => `${chunk.markdown}\n\n${pageFooter(chunk.label, settings)}`).join("\n\n");
  const markdown = `${settings.writeMetadata ? `${frontmatter(metadata, sourceName)}\n\n` : ""}${content}\n`;
  return {
    markdown,
    metadata,
    assets,
    pageCount: chunks.length,
    usedSemanticPageNumbers,
    warnings
  };
}
