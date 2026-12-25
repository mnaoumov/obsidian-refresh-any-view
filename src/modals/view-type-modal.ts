import type { ModalBaseConstructorParams } from '@mnaoumov/obsidian-lib/modals/modal';

import { ModalBase } from '@mnaoumov/obsidian-lib/modals/modal';
import { CopyableValueComponent } from '@mnaoumov/obsidian-lib/setting-components/copyable-value-component';
import { ButtonComponent } from 'obsidian';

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
 * Shows a whole view type, wrapped when it is long, with a button that copies it.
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

    // The component lays its container out as a row, so it gets one of its own instead of the modal's content.
    new CopyableValueComponent(this.contentEl.createDiv())
      .setValue(this.viewType)
      .onCopy(this.copyViewType);

    const buttonContainerEl = this.contentEl.createDiv({ cls: 'modal-button-container' });
    new ButtonComponent(buttonContainerEl)
      .setButtonText('Close')
      .onClick(() => {
        this.close();
      });
  }
}
