import { MonkeyAroundComponent } from '@mnaoumov/obsidian-lib/components/monkey-around-component';
import {
  convertAsyncToSync,
  invokeAsyncSafely
} from '@mnaoumov/typescript-lib/async';
import {
  Menu,
  WorkspaceLeaf
} from 'obsidian';

import type { RefreshAnyViewComponent } from '../refresh-any-view-component.ts';
import type { ViewTypeDisplay } from '../view-type-display.ts';

export class WorkspaceLeafOnOpenTabHeaderMenuPatchComponent extends MonkeyAroundComponent {
  public constructor(
    private readonly refreshAnyViewComponent: RefreshAnyViewComponent,
    private readonly viewTypeDisplay: ViewTypeDisplay
  ) {
    super();
  }

  public override onload(): void {
    this.registerMethodPatch({
      $object: WorkspaceLeaf.prototype,
      methodName: 'onOpenTabHeaderMenu',
      patchHandler: ({
        fallback,
        originalArguments: [$event],
        originalThis
      }) => {
        const leaf = originalThis;
        fallback();
        const menu = Menu.forEvent($event);
        menu.addItem((item) => {
          item.setTitle('Refresh view');
          item.setIcon('refresh-cw');
          item.setSection('pane');
          item.onClick(convertAsyncToSync(async () => this.refreshAnyViewComponent.refreshView(leaf.view)));
        });

        menu.addItem((item) => {
          item.setTitle('Show view type');
          item.setIcon('info');
          item.setSection('pane');
          item.onClick(() => {
            invokeAsyncSafely(() => this.viewTypeDisplay.showViewType(leaf.view.getViewType()));
          });
        });
      }
    });
  }
}
