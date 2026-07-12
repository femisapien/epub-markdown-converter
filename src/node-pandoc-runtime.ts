import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { promisify } from "node:util";
import type { PandocRuntime } from "./epub-converter";

const execFileAsync = promisify(execFile);

function mediaTypeForPath(filePath: string): string {
  const extension = path.extname(filePath).toLocaleLowerCase();
  const mediaTypes: Record<string, string> = {
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".gif": "image/gif",
    ".svg": "image/svg+xml",
    ".webp": "image/webp",
    ".avif": "image/avif",
    ".bmp": "image/bmp"
  };
  return mediaTypes[extension] ?? "application/octet-stream";
}

async function collectMediaFiles(root: string, current = ""): Promise<Array<{ relativePath: string; mediaType: string; data: ArrayBuffer }>> {
  const directory = path.join(root, current);
  const entries = await fs.readdir(directory, { withFileTypes: true });
  const files: Array<{ relativePath: string; mediaType: string; data: ArrayBuffer }> = [];
  for (const entry of entries) {
    const relativePath = path.join(current, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await collectMediaFiles(root, relativePath)));
      continue;
    }
    if (!entry.isFile()) continue;
    const buffer = await fs.readFile(path.join(root, relativePath));
    files.push({
      relativePath: relativePath.split("\\").join("/"),
      mediaType: mediaTypeForPath(relativePath),
      data: buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength)
    });
  }
  return files;
}

/** Desktop-only filesystem and process boundary used by the tested Pandoc orchestrator. */
export function createNodePandocRuntime(): PandocRuntime {
  return {
    platform: process.platform,
    environment: process.env,
    createWorkspace: () => fs.mkdtemp(path.join(os.tmpdir(), "epub-markdown-")),
    createDirectory: (directory) => fs.mkdir(directory, { recursive: true }).then(() => undefined),
    writeBinary: (filePath, data) => fs.writeFile(filePath, Buffer.from(data)),
    readText: (filePath) => fs.readFile(filePath, "utf8"),
    run: async (executable, args, cwd) => {
      await execFileAsync(executable, args, {
        cwd,
        windowsHide: true,
        maxBuffer: 16 * 1024 * 1024
      });
    },
    collectMedia: (root) => collectMediaFiles(root),
    cleanup: (directory) => fs.rm(directory, { recursive: true, force: true })
  };
}
