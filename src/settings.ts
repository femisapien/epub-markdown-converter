import { PluginSettingTab, Setting } from "obsidian";
import type { App } from "obsidian";
import type EpubMarkdownPlugin from "./main";
import type { ConverterSettings } from "./types";

export const DEFAULT_SETTINGS: ConverterSettings = {
  addHorizontalRules: true,
  pageLabelStyle: "plain",
  sourceAction: "move",
  writeMetadata: true,
  overwriteExisting: false,
  openAfterConversion: true,
  confirmBeforeDelete: true,
  conversionEngine: "auto",
  pandocPath: ""
};

export class EpubMarkdownSettingTab extends PluginSettingTab {
  constructor(app: App, private readonly plugin: EpubMarkdownPlugin) {
    super(app, plugin);
  }

  override display(): void {
    const { containerEl } = this;
    containerEl.empty();
    containerEl.createEl("h2", { text: "EPUB Markdown Converter" });
    containerEl.createEl("p", {
      cls: "epub-md-settings-intro",
      text: "Conversion is local and uses Pandoc for higher-fidelity tables and figures when available. The built-in engine remains available as a fallback."
    });

    new Setting(containerEl)
      .setName("Conversion engine")
      .setDesc("Auto prefers Pandoc and falls back to the built-in engine. Pandoc produces substantially better tables and figure placement for complex EPUBs.")
      .addDropdown((dropdown) =>
        dropdown
          .addOption("auto", "Auto (Pandoc preferred)")
          .addOption("pandoc", "Pandoc only")
          .addOption("built-in", "Built-in only")
          .setValue(this.plugin.settings.conversionEngine)
          .onChange(async (value) => {
            this.plugin.settings.conversionEngine = value as ConverterSettings["conversionEngine"];
            await this.plugin.saveSettings();
            this.display();
          })
      );

    if (this.plugin.settings.conversionEngine !== "built-in") {
      new Setting(containerEl)
        .setName("Pandoc executable path")
        .setDesc("Optional. Leave blank for automatic detection, or enter the full path to pandoc.exe.")
        .addText((text) =>
          text
            .setPlaceholder("C:\\Program Files\\Pandoc\\pandoc.exe")
            .setValue(this.plugin.settings.pandocPath)
            .onChange(async (value) => {
              this.plugin.settings.pandocPath = value.trim();
              await this.plugin.saveSettings();
            })
        );
    }

    new Setting(containerEl)
      .setName("Page separators")
      .setDesc("Add a horizontal rule after each page label.")
      .addToggle((toggle) =>
        toggle.setValue(this.plugin.settings.addHorizontalRules).onChange(async (value) => {
          this.plugin.settings.addHorizontalRules = value;
          await this.plugin.saveSettings();
        })
      );

    new Setting(containerEl)
      .setName("Page-label style")
      .setDesc("Page labels are always written. Generated labels are explicitly identified when the EPUB has no print-page map.")
      .addDropdown((dropdown) =>
        dropdown
          .addOption("plain", "Plain text")
          .addOption("bold", "Bold text")
          .addOption("comment", "HTML comment")
          .setValue(this.plugin.settings.pageLabelStyle)
          .onChange(async (value) => {
            this.plugin.settings.pageLabelStyle = value as ConverterSettings["pageLabelStyle"];
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName("Original EPUB after conversion")
      .setDesc("Keep it where it is, move it into the new book folder, or send it to the system trash after a successful conversion.")
      .addDropdown((dropdown) =>
        dropdown
          .addOption("keep", "Keep in current location")
          .addOption("move", "Move into book folder")
          .addOption("delete", "Delete after success")
          .setValue(this.plugin.settings.sourceAction)
          .onChange(async (value) => {
            this.plugin.settings.sourceAction = value as ConverterSettings["sourceAction"];
            await this.plugin.saveSettings();
            this.display();
          })
      );

    if (this.plugin.settings.sourceAction === "delete") {
      new Setting(containerEl)
        .setName("Confirm before deletion")
        .setDesc("Ask for confirmation on every conversion. Keeping this enabled is strongly recommended.")
        .addToggle((toggle) =>
          toggle.setValue(this.plugin.settings.confirmBeforeDelete).onChange(async (value) => {
            this.plugin.settings.confirmBeforeDelete = value;
            await this.plugin.saveSettings();
          })
        );
    }

    new Setting(containerEl)
      .setName("Write EPUB metadata")
      .setDesc("Add title, author, language, identifier, publisher, source file, and conversion time as YAML frontmatter when available.")
      .addToggle((toggle) =>
        toggle.setValue(this.plugin.settings.writeMetadata).onChange(async (value) => {
          this.plugin.settings.writeMetadata = value;
          await this.plugin.saveSettings();
        })
      );

    new Setting(containerEl)
      .setName("Overwrite generated files")
      .setDesc("Allow a repeated conversion to replace Markdown and assets with matching names. The original EPUB is never overwritten.")
      .addToggle((toggle) =>
        toggle.setValue(this.plugin.settings.overwriteExisting).onChange(async (value) => {
          this.plugin.settings.overwriteExisting = value;
          await this.plugin.saveSettings();
        })
      );

    new Setting(containerEl)
      .setName("Open Markdown after conversion")
      .setDesc("Open the generated book note after all file operations finish.")
      .addToggle((toggle) =>
        toggle.setValue(this.plugin.settings.openAfterConversion).onChange(async (value) => {
          this.plugin.settings.openAfterConversion = value;
          await this.plugin.saveSettings();
        })
      );
  }
}
