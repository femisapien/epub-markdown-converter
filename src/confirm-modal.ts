import { Modal, Setting } from "obsidian";
import type { App } from "obsidian";

/** A small explicit confirmation guard used only for destructive source deletion. */
export class ConfirmDeleteModal extends Modal {
  private resolve!: (confirmed: boolean) => void;
  private settled = false;

  constructor(app: App, private readonly fileName: string) {
    super(app);
  }

  waitForAnswer(): Promise<boolean> {
    return new Promise((resolve) => {
      this.resolve = resolve;
      this.open();
    });
  }

  override onOpen(): void {
    this.titleEl.setText("Delete original EPUB after conversion?");
    this.contentEl.createEl("p", {
      text: `“${this.fileName}” will be sent to the system trash only after the Markdown file and every extracted asset have been written successfully.`
    });
    new Setting(this.contentEl)
      .addButton((button) =>
        button.setButtonText("Cancel").onClick(() => {
          this.finish(false);
        })
      )
      .addButton((button) =>
        button
          .setButtonText("Convert and delete")
          .setWarning()
          .onClick(() => {
            this.finish(true);
          })
      );
  }

  override onClose(): void {
    this.contentEl.empty();
    if (!this.settled) this.finish(false);
  }

  private finish(answer: boolean): void {
    if (this.settled) return;
    this.settled = true;
    this.resolve(answer);
    this.close();
  }
}
