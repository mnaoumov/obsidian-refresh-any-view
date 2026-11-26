import { GlobalCommandHandler } from '@mnaoumov/obsidian-lib/command-handlers/global-command-handler';

import type { RefreshAnyViewComponent } from '../refresh-any-view-component.ts';
import type { ViewTypeDisplay } from '../view-type-display.ts';

interface CopyActiveViewTypeCommandHandlerConstructorParams {
  readonly refreshAnyViewComponent: RefreshAnyViewComponent;
  readonly viewTypeDisplay: ViewTypeDisplay;
}

export class CopyActiveViewTypeCommandHandler extends GlobalCommandHandler {
  private readonly refreshAnyViewComponent: RefreshAnyViewComponent;
  private readonly viewTypeDisplay: ViewTypeDisplay;

  public constructor(params: CopyActiveViewTypeCommandHandlerConstructorParams) {
    super({
      icon: 'copy',
      id: 'copy-active-view-type',
      name: 'Copy active view type'
    });
    this.refreshAnyViewComponent = params.refreshAnyViewComponent;
    this.viewTypeDisplay = params.viewTypeDisplay;
  }

  protected override canExecute(): boolean {
    return this.refreshAnyViewComponent.getActiveView() !== null;
  }

  protected override async execute(): Promise<void> {
    const view = this.refreshAnyViewComponent.getActiveView();
    if (!view) {
      return;
    }

    await this.viewTypeDisplay.copyViewTypeOrShowIt(view.getViewType());
  }
}
