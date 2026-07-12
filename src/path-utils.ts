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
