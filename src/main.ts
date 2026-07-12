import {
  Notice,
  Plugin,
  TFile,
  TFolder,
  normalizePath
} from "obsidian";
import type { Menu, TAbstractFile } from "obsidian";
import { ConfirmDeleteModal } from "./confirm-modal";
import { convertEpub } from "./epub-converter";
import { safeVaultName } from "./path-utils";
import { DEFAULT_SETTINGS, EpubMarkdownSettingTab } from "./settings";
import type { ConvertedAsset, ConverterSettings } from "./types";

export default class EpubMarkdownPlugin extends Plugin {
  override settings: ConverterSettings = { ...DEFAULT_SETTINGS };
  private activeConversions = new Set<string>();

  override async onload(): Promise<void> {
    await this.loadSettings();
    this.addSettingTab(new EpubMarkdownSettingTab(this.app, this));

    this.addCommand({
      id: "convert-active-epub-to-markdown",
      name: "Convert active EPUB to Markdown",
      checkCallback: (checking) => {
        const file = this.app.workspace.getActiveFile();
        if (!file || file.extension.toLocaleLowerCase() !== "epub") return false;
        if (!checking) void this.convertFile(file);
        return true;
      }
    });

    this.registerEvent(
      this.app.workspace.on("file-menu", (menu: Menu, file: TAbstractFile) => {
        if (!(file instanceof TFile) || file.extension.toLocaleLowerCase() !== "epub") return;
        menu.addItem((item) =>
          item
            .setTitle("Convert EPUB to Markdown")
            .setIcon("file-text")
            .onClick(() => void this.convertFile(file))
        );
      })
    );
  }

  async loadSettings(): Promise<void> {
    this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
  }

  async saveSettings(): Promise<void> {
    await this.saveData(this.settings);
  }

  private async convertFile(file: TFile): Promise<void> {
    if (this.activeConversions.has(file.path)) {
      new Notice(`A conversion is already running for ${file.name}.`);
      return;
    }
    if (this.settings.sourceAction === "delete" && this.settings.confirmBeforeDelete) {
      const confirmed = await new ConfirmDeleteModal(this.app, file.name).waitForAnswer();
      if (!confirmed) return;
    }

    this.activeConversions.add(file.path);
    const workingNotice = new Notice(`Converting ${file.name} locally…`, 0);
    try {
      const sourceData = await this.app.vault.readBinary(file);
      const result = await convertEpub(sourceData, file.name, this.settings);
      const sourceBase = file.name.replace(/\.epub$/i, "");
      const folderName = safeVaultName(sourceBase, "Converted EPUB");
      const parentPath = file.parent?.path && file.parent.path !== "/" ? file.parent.path : "";
      const rootPath = normalizePath(parentPath ? `${parentPath}/${folderName}` : folderName);
      const assetsPath = normalizePath(`${rootPath}/assets`);
      const markdownPath = normalizePath(`${rootPath}/${folderName}.md`);

      await this.preflight(rootPath, assetsPath, markdownPath, file, result.assets);
      await this.ensureFolder(rootPath);
      await this.ensureFolder(assetsPath);
      for (const asset of result.assets) {
        await this.writeBinary(normalizePath(`${assetsPath}/${asset.outputName}`), asset.data);
      }
      await this.writeText(markdownPath, result.markdown);

      if (this.settings.sourceAction === "move") {
        await this.app.fileManager.renameFile(file, normalizePath(`${rootPath}/${file.name}`));
      } else if (this.settings.sourceAction === "delete") {
        await this.app.vault.trash(file, true);
      }

      workingNotice.hide();
      const generated = result.warnings.some((warning) => warning.code === "generated-pages");
      new Notice(
        `Converted ${file.name}: ${result.pageCount} page labels, ${result.assets.length} assets.${
          generated ? " Some page labels are generated logical pages; see the Markdown labels." : ""
        }`,
        8000
      );
      if (this.settings.openAfterConversion) {
        const markdownFile = this.app.vault.getAbstractFileByPath(markdownPath);
        if (markdownFile instanceof TFile) await this.app.workspace.getLeaf(false).openFile(markdownFile);
      }
    } catch (error) {
      workingNotice.hide();
      const message = error instanceof Error ? error.message : String(error);
      console.error("EPUB Markdown Converter failed", error);
      new Notice(`EPUB conversion failed: ${message}`, 12000);
    } finally {
      this.activeConversions.delete(file.path);
    }
  }

  private async preflight(
    rootPath: string,
    assetsPath: string,
    markdownPath: string,
    source: TFile,
    assets: ConvertedAsset[]
  ): Promise<void> {
    const root = this.app.vault.getAbstractFileByPath(rootPath);
    if (root && !(root instanceof TFolder)) throw new Error(`Output path is a file, not a folder: ${rootPath}`);
    const assetFolder = this.app.vault.getAbstractFileByPath(assetsPath);
    if (assetFolder && !(assetFolder instanceof TFolder)) throw new Error(`Asset path is a file, not a folder: ${assetsPath}`);

    const generatedPaths = [markdownPath, ...assets.map((asset) => normalizePath(`${assetsPath}/${asset.outputName}`))];
    if (!this.settings.overwriteExisting) {
      const collision = generatedPaths.find((path) => this.app.vault.getAbstractFileByPath(path));
      if (collision) {
        throw new Error(`Generated file already exists: ${collision}. Enable “Overwrite generated files” to reconvert.`);
      }
    }
    if (this.settings.sourceAction === "move") {
      const destination = normalizePath(`${rootPath}/${source.name}`);
      if (this.app.vault.getAbstractFileByPath(destination)) {
        throw new Error(`The original EPUB destination already exists and will not be overwritten: ${destination}`);
      }
    }
  }

  private async ensureFolder(path: string): Promise<void> {
    if (!path || this.app.vault.getAbstractFileByPath(path)) return;
    const parent = path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "";
    if (parent) await this.ensureFolder(parent);
    if (!this.app.vault.getAbstractFileByPath(path)) await this.app.vault.createFolder(path);
  }

  private async writeText(path: string, content: string): Promise<void> {
    const existing = this.app.vault.getAbstractFileByPath(path);
    if (existing instanceof TFile) await this.app.vault.modify(existing, content);
    else if (existing) throw new Error(`Cannot write Markdown over a folder: ${path}`);
    else await this.app.vault.create(path, content);
  }

  private async writeBinary(path: string, data: ArrayBuffer): Promise<void> {
    const existing = this.app.vault.getAbstractFileByPath(path);
    if (existing instanceof TFile) await this.app.vault.modifyBinary(existing, data);
    else if (existing) throw new Error(`Cannot write an asset over a folder: ${path}`);
    else await this.app.vault.createBinary(path, data);
  }
}
