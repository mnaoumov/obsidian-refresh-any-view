import type { ModalBaseConstructorParams } from '@mnaoumov/obsidian-lib/modals/modal';

import { ModalBase } from '@mnaoumov/obsidian-lib/modals/modal';
import { convertAsyncToSync } from '@mnaoumov/typescript-lib/async';
import {
  ButtonComponent,
  Setting
} from 'obsidian';

/**
 * Parameters for {@link ViewTypeModal}.
 */
export interface ViewTypeModalConstructorParams extends ModalBaseConstructorParams<undefined> {
  /**
   * Copies the view type to the clipboard, telling the user how it went.
   */
  readonly copyViewType: (viewType: string) => Promise<unknown>;

  /**
   * The view type to show.
   */
  readonly viewType: string;
}

/**
 * Shows a view type in a read-only text box, with a button that copies it.
 */
export class ViewTypeModal extends ModalBase<undefined> {
  private readonly copyViewType: (viewType: string) => Promise<unknown>;
  private readonly viewType: string;

  public constructor(params: ViewTypeModalConstructorParams) {
    super(params);
    this.copyViewType = params.copyViewType;
    this.viewType = params.viewType;
  }

  public override onClose(): void {
    this.contentEl.empty();
    this.promiseResolve(undefined);
  }

  public override onOpen(): void {
    this.titleEl.setText('View type');

    new Setting(this.contentEl)
      .addText((text) => {
        text.setValue(this.viewType);
        text.inputEl.readOnly = true;
        text.inputEl.addEventListener('focus', () => {
          text.inputEl.select();
        });
      })
      .addExtraButton((button) => {
        button.setIcon('copy');
        button.setTooltip('Copy');
        button.onClick(convertAsyncToSync(async () => {
          await this.copyViewType(this.viewType);
        }));
      });

    const buttonContainerEl = this.contentEl.createDiv({ cls: 'modal-button-container' });
    new ButtonComponent(buttonContainerEl)
      .setButtonText('Close')
      .onClick(() => {
        this.close();
      });
  }
}
