import {
  FuzzySuggestModal,
  Notice,
  Plugin,
  TFile,
  TFolder,
  normalizePath
} from "obsidian";
import type { Menu, TAbstractFile } from "obsidian";
import { ConfirmDeleteModal } from "./confirm-modal";
import { convertEpub, convertEpubWithPandoc } from "./epub-converter";
import { createNodePandocRuntime } from "./node-pandoc-runtime";
import { findEpubFiles, safeVaultName } from "./path-utils";
import { DEFAULT_SETTINGS, EpubMarkdownSettingTab } from "./settings";
import type { ConvertedAsset, ConverterSettings } from "./types";

/** Lets the user choose an EPUB when Obsidian has no EPUB as its active file. */
class EpubFileSuggestModal extends FuzzySuggestModal<TFile> {
  constructor(
    app: EpubMarkdownPlugin["app"],
    private readonly files: TFile[],
    private readonly onChoose: (file: TFile) => void
  ) {
    super(app);
    this.setPlaceholder("Choose an EPUB to convert…");
  }

  getItems(): TFile[] {
    return this.files;
  }

  getItemText(file: TFile): string {
    return file.path;
  }

  onChooseItem(file: TFile): void {
    this.onChoose(file);
  }
}

export default class EpubMarkdownPlugin extends Plugin {
  override settings: ConverterSettings = { ...DEFAULT_SETTINGS };
  private activeConversions = new Set<string>();

  override async onload(): Promise<void> {
    await this.loadSettings();
    this.addSettingTab(new EpubMarkdownSettingTab(this.app, this));

    this.addCommand({
      id: "convert-active-epub-to-markdown",
      name: "Convert EPUB to Markdown…",
      // Keep the command visible at all times. EPUB attachments do not always
      // become Obsidian's active file, and third-party file browsers may not
      // emit the core workspace file-menu event used below.
      callback: () => this.chooseAndConvertEpub()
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

  /** Convert the active EPUB, or open a vault-wide EPUB selector as fallback. */
  private chooseAndConvertEpub(): void {
    const activeFile = this.app.workspace.getActiveFile();
    if (activeFile?.extension.toLocaleLowerCase() === "epub") {
      void this.convertFile(activeFile);
      return;
    }

    const epubFiles = findEpubFiles(this.app.vault.getFiles());
    if (epubFiles.length === 0) {
      new Notice("No EPUB files were found in this vault.");
      return;
    }

    new EpubFileSuggestModal(this.app, epubFiles, (file) => void this.convertFile(file)).open();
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
      const builtInResult = await convertEpub(sourceData, file.name, this.settings);
      let result = builtInResult;
      let engine = "built-in";
      if (this.settings.conversionEngine !== "built-in") {
        try {
          result = await convertEpubWithPandoc(
            sourceData,
            file.name,
            builtInResult,
            this.settings,
            this.settings.pandocPath,
            createNodePandocRuntime()
          );
          engine = "Pandoc";
        } catch (error) {
          if (this.settings.conversionEngine === "pandoc") throw error;
          const message = error instanceof Error ? error.message : String(error);
          console.warn("Pandoc conversion unavailable; using built-in engine", error);
          new Notice(`Pandoc unavailable; using the built-in engine. ${message}`, 8000);
        }
      }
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
        `Converted ${file.name} with ${engine}: ${result.pageCount} page labels, ${result.assets.length} assets.${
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
