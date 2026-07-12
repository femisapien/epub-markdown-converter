/** POSIX path helpers are used because paths inside every EPUB use forward slashes. */
export function normalizeInternalPath(path: string): string {
  const output: string[] = [];
  for (const segment of path.replace(/\\/g, "/").split("/")) {
    if (!segment || segment === ".") continue;
    if (segment === "..") output.pop();
    else output.push(segment);
  }
  return output.join("/");
}

export function dirnameInternal(path: string): string {
  const normalized = normalizeInternalPath(path);
  const slash = normalized.lastIndexOf("/");
  return slash < 0 ? "" : normalized.slice(0, slash);
}

export function resolveInternalPath(baseFile: string, href: string): string {
  const cleanHref = decodeURIComponent(href.split("#", 1)[0] ?? "");
  if (!cleanHref) return normalizeInternalPath(baseFile);
  return normalizeInternalPath(`${dirnameInternal(baseFile)}/${cleanHref}`);
}

export function basenameInternal(path: string): string {
  return normalizeInternalPath(path).split("/").pop() ?? "asset";
}

export function safeVaultName(name: string, fallback: string): string {
  const cleaned = name
    .replace(/[\\/:*?"<>|]/g, "-")
    .split("")
    .filter((character) => character.charCodeAt(0) > 31)
    .join("")
    .replace(/\s+/g, " ")
    .replace(/[. ]+$/g, "")
    .trim();
  return cleaned || fallback;
}

export function yamlString(value: string): string {
  return JSON.stringify(value.replace(/\r?\n/g, " "));
}

/**
 * Return every EPUB-like vault file in deterministic path order.
 *
 * The structural type keeps this helper independent from Obsidian's runtime,
 * which makes the filtering rule directly testable while still accepting
 * Obsidian TFile objects.
 */
export function findEpubFiles<T extends { path: string; extension: string }>(files: readonly T[]): T[] {
  return files
    .filter((file) => file.extension.toLocaleLowerCase() === "epub")
    .sort((left, right) => left.path.localeCompare(right.path));
}
