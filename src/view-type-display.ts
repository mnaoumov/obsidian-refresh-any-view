import type { PluginNoticeComponent } from '@mnaoumov/obsidian-lib/components/plugin-notice-component';
import type { App } from 'obsidian';

import { appendCodeBlock } from '@mnaoumov/obsidian-lib/html-element';
import { showModal } from '@mnaoumov/obsidian-lib/modals/modal';

import { ViewTypeModal } from './modals/view-type-modal.ts';

interface ViewTypeDisplayConstructorParams {
  readonly app: App;
  readonly pluginNoticeComponent: PluginNoticeComponent;
}

/**
 * Shows a view's type to the user and copies it to the clipboard.
 */
export class ViewTypeDisplay {
  private readonly app: App;
  private readonly pluginNoticeComponent: PluginNoticeComponent;

  public constructor(params: ViewTypeDisplayConstructorParams) {
    this.app = params.app;
    this.pluginNoticeComponent = params.pluginNoticeComponent;
  }

  /**
   * Copies a view type to the clipboard and shows a notice naming it, or a notice saying the copy failed.
   *
   * @param viewType - The view type.
   */
  public async copyViewType(viewType: string): Promise<void> {
    await this.writeToClipboard(viewType);
  }

  /**
   * Copies a view type to the clipboard, and when the clipboard refuses the write, opens the modal that shows
   * it, so it can still be copied by hand.
   *
   * @param viewType - The view type.
   */
  public async copyViewTypeOrShowIt(viewType: string): Promise<void> {
    if (!await this.writeToClipboard(viewType)) {
      await this.showViewType(viewType);
    }
  }

  /**
   * Opens a modal that shows a view type, with a button that copies it.
   *
   * @param viewType - The view type.
   */
  public async showViewType(viewType: string): Promise<void> {
    await showModal<undefined>((promiseResolve): ViewTypeModal =>
      new ViewTypeModal({
        app: this.app,
        copyViewType: (type) => this.copyViewType(type),
        promiseResolve,
        viewType
      })
    );
  }

  private async writeToClipboard(viewType: string): Promise<boolean> {
    try {
      await activeWindow.navigator.clipboard.writeText(viewType);
    } catch (error) {
      console.error('Could not copy the view type to the clipboard', error);
      this.pluginNoticeComponent.showNotice('Could not copy the view type to the clipboard. Select it and copy it by hand.');
      return false;
    }

    this.pluginNoticeComponent.showNotice(createFragment((fragment) => {
      fragment.appendText('Copied view type ');
      appendCodeBlock(fragment, viewType);
      fragment.appendText(' to the clipboard.');
    }));
    return true;
  }
}
