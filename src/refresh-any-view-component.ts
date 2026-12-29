import type { PluginNoticeComponent } from '@mnaoumov/obsidian-lib/components/plugin-notice-component';
import type { App } from 'obsidian';

import { registerAsyncEvent } from '@mnaoumov/obsidian-lib/components/async-events-component';
import { LayoutReadyComponent } from '@mnaoumov/obsidian-lib/components/layout-ready-component';
import { isFile } from '@mnaoumov/obsidian-lib/file-system';
import { getCacheSafe } from '@mnaoumov/obsidian-lib/metadata-cache';
import {
  convertAsyncToSync,
  invokeAsyncSafely
} from '@mnaoumov/typescript-lib/async';
import { castTo } from '@mnaoumov/typescript-lib/object-utils';
import {
  FileView,
  ItemView,
  MarkdownView,
  TAbstractFile,
  TextFileView,
  View,
  WorkspaceLeaf
} from 'obsidian';

import type { PluginSettingsComponent } from './plugin-settings-component.ts';
import type { ViewTypeDisplay } from './view-type-display.ts';

import {
  AutoRefreshEvent,
  AutoRefreshEventComponent
} from './auto-refresh-event-component.ts';
import { getNoteAutoRefreshOverride } from './note-auto-refresh-override.ts';
import { WorkspaceLeafOnOpenTabHeaderMenuPatchComponent } from './patches/workspace-leaf-on-open-tab-header-menu-patch-component.ts';
import { AutoRefreshMode } from './plugin-settings.ts';

interface RefreshAnyViewComponentConstructorParams {
  readonly app: App;
  readonly pluginNoticeComponent: PluginNoticeComponent;
  readonly pluginSettingsComponent: PluginSettingsComponent;
  readonly viewTypeDisplay: ViewTypeDisplay;
}

export class RefreshAnyViewComponent extends LayoutReadyComponent {
  /**
   * Whether automatic refresh (timer, file change, day change and window focus) is paused. A runtime state only: the settings are never
   * changed, so resuming restores the configured behavior, and a restart starts unpaused.
   *
   * @returns Whether automatic refresh is paused.
   */
  public get isAutoRefreshPaused(): boolean {
    return this._isAutoRefreshPaused;
  }

  private _isAutoRefreshPaused = false;
  private readonly autoRefreshEventsMissedWhilePaused = new Set<AutoRefreshEvent>();
  private autoRefreshIntervalId: null | number = null;
  private readonly autoRefreshPauseChangeListeners = new Set<() => void>();
  private readonly filePathsModifiedWhilePaused = new Set<string>();
  private readonly itemViews = new WeakSet<ItemView>();
  private readonly pluginNoticeComponent: PluginNoticeComponent;
  private readonly pluginSettingsComponent: PluginSettingsComponent;
  private readonly viewTypeDisplay: ViewTypeDisplay;

  public constructor(params: RefreshAnyViewComponentConstructorParams) {
    super(params.app);
    this.pluginNoticeComponent = params.pluginNoticeComponent;
    this.pluginSettingsComponent = params.pluginSettingsComponent;
    this.viewTypeDisplay = params.viewTypeDisplay;
  }

  public getActiveView(): null | View {
    return this.app.workspace.getActiveViewOfType(View);
  }

  /**
   * Whether any automatic refresh is configured: a timer mode other than `Off`, or refresh on file change, day change or
   * window focus.
   *
   * @returns Whether automatic refresh is configured.
   */
  public isAutoRefreshConfigured(): boolean {
    const settings = this.pluginSettingsComponent.settings;
    return settings.autoRefreshMode !== AutoRefreshMode.Off
      || settings.shouldAutoRefreshOnDayChange
      || settings.shouldAutoRefreshOnFileChange
      || settings.shouldAutoRefreshOnWindowFocus;
  }

  /**
   * Registers a listener called whenever automatic refresh is paused or resumed.
   *
   * @param listener - The listener.
   * @returns A function that removes the listener.
   */
  public onAutoRefreshPauseChange(listener: () => void): () => void {
    this.autoRefreshPauseChangeListeners.add(listener);
    return (): void => {
      this.autoRefreshPauseChangeListeners.delete(listener);
    };
  }

  public override onload(): void {
    super.onload();
    this.registerEvent(this.app.workspace.on('layout-change', this.handleLayoutChange.bind(this)));
  }

  public async refreshAllOpenViews(): Promise<void> {
    await this.refreshViews(() => true);
  }

  public async refreshAllVisibleViews(): Promise<void> {
    await this.refreshViews(this.isVisibleView.bind(this));
  }

  public async refreshView(view: View): Promise<void> {
    const leaf = view.leaf;

    const viewScrollTop = view.containerEl.scrollTop;
    const viewScrollLeft = view.containerEl.scrollLeft;

    await leaf.loadIfDeferred();

    if (view instanceof TextFileView && view.dirty) {
      await view.save();
    }

    if (view instanceof MarkdownView) {
      if (view.file) {
        await getCacheSafe(this.app, view.file);
      }

      if (view.getMode() === 'preview') {
        if (this.pluginSettingsComponent.settings.shouldUseQuickMarkdownViewRefresh) {
          view.previewMode.rerender(true);
        } else {
          await leaf.rebuildView();
        }

        restoreScrollPosition();

        return;
      }

      let cm = view.editor.cm;
      const scrollTop = cm.scrollDOM.scrollTop;
      const text = cm.state.doc;
      const selection = cm.state.selection;
      if (this.pluginSettingsComponent.settings.shouldUseQuickMarkdownViewRefresh) {
        cm.dispatch({
          changes: {
            from: 0,
            to: text.length
          }
        });
        // Replace what is left rather than insert before it: for a note holding only properties, Obsidian filters
        // the deletion above and keeps the frontmatter, so an insert would duplicate it.
        cm.dispatch({
          changes: {
            from: 0,
            insert: text,
            to: cm.state.doc.length
          },
          selection
        });
      } else {
        await leaf.rebuildView();
        // eslint-disable-next-line require-atomic-updates -- Ignore possible race condition.
        cm = view.editor.cm;
      }
      window.requestAnimationFrame(() => {
        cm.scrollDOM.scrollTop = scrollTop;
      });
      return;
    }

    await leaf.rebuildView();
    restoreScrollPosition();

    function restoreScrollPosition(): void {
      window.requestAnimationFrame(() => {
        view.containerEl.scrollTop = viewScrollTop;
        view.containerEl.scrollLeft = viewScrollLeft;
      });
    }
  }

  /**
   * Pauses automatic refresh, or resumes it. Resuming refreshes once what automatic refresh would have
   * refreshed meanwhile: the views the timer covers, the views of files changed while paused, and the views of a day
   * change or window focus missed while paused.
   *
   * Ported from `Dataview Toggle` (https://github.com/p1tt1/obsidian-dataview-toggle, MIT, copyright (c) 2026
   * p1tt1; the full notice is in `toggle-auto-refresh-pause-command-handler.ts`), its `toggle` in `src/main.ts`,
   * and generalized from pausing `Dataview` to pausing this plugin's own automatic refresh.
   */
  public async toggleAutoRefreshPause(): Promise<void> {
    this._isAutoRefreshPaused = !this._isAutoRefreshPaused;

    for (const listener of this.autoRefreshPauseChangeListeners) {
      listener();
    }

    if (this._isAutoRefreshPaused) {
      this.pluginNoticeComponent.showNotice('Auto refresh paused.');
      return;
    }

    this.pluginNoticeComponent.showNotice('Auto refresh resumed.');

    const modifiedFilePaths = new Set(this.filePathsModifiedWhilePaused);
    this.filePathsModifiedWhilePaused.clear();
    const missedEvents = [...this.autoRefreshEventsMissedWhilePaused].filter(($event) => this.isAutoRefreshEventEnabled($event));
    this.autoRefreshEventsMissedWhilePaused.clear();
    await this.refreshViews((view) => {
      if (!this.canAutoRefreshView(view)) {
        return false;
      }

      if (this.isMatchingAutoRefreshMode(view) || this.isMatchingAutoRefreshEvents(view, missedEvents)) {
        return true;
      }

      return this.pluginSettingsComponent.settings.shouldAutoRefreshOnFileChange && view instanceof FileView && view.file !== null
        && modifiedFilePaths.has(view.file.path);
    });
  }

  protected override async onLayoutReady(): Promise<void> {
    this.handleLayoutChange();
    this.registerEvent(this.app.vault.on('modify', this.handleModify.bind(this)));
    await this.loadDeferredViews();
    this.registerAutoRefreshTimer();

    registerAsyncEvent(
      this,
      this.pluginSettingsComponent.on('saveSettings', () => {
        this.registerAutoRefreshTimer();
      })
    );

    this.addChild(new AutoRefreshEventComponent({ app: this.app, onEvents: this.handleAutoRefreshEvents.bind(this) }));
    this.addChild(new WorkspaceLeafOnOpenTabHeaderMenuPatchComponent(this, this.viewTypeDisplay));
  }

  private canAutoRefreshView(view: View): boolean {
    const noteOverride = this.getNoteOverride(view);
    if (noteOverride === false) {
      return false;
    }

    if (noteOverride !== true && !this.pluginSettingsComponent.settings.isViewTypeIncluded(view.getViewType())) {
      return false;
    }

    if (view.leaf.isDeferred && !this.pluginSettingsComponent.settings.shouldLoadDeferredViewsOnAutoRefresh) {
      return false;
    }

    if (view instanceof MarkdownView && view.getMode() === 'source' && !this.pluginSettingsComponent.settings.shouldAutoRefreshMarkdownViewInSourceMode) {
      return false;
    }

    return true;
  }

  private async executeKeepingFocus(callback: () => Promise<void>): Promise<void> {
    // Every element that can have the focus has `focus()`. A class check would be wrong in a pop-out window before Obsidian 1.16.
    const activeElement = castTo<HTMLOrSVGElement | null>(activeDocument.activeElement);
    try {
      await callback();
    } finally {
      activeElement?.focus();
    }
  }

  private getLeaves(checkLeaf: (leaf: WorkspaceLeaf) => boolean): WorkspaceLeaf[] {
    const leaves: WorkspaceLeaf[] = [];
    this.app.workspace.iterateAllLeaves((leaf) => {
      if (checkLeaf(leaf)) {
        leaves.push(leaf);
      }
    });
    return leaves;
  }

  private getNoteOverride(view: View): boolean | null {
    const file = view instanceof FileView ? view.file : null;
    const frontmatter = file ? this.app.metadataCache.getFileCache(file)?.frontmatter : undefined;
    return getNoteAutoRefreshOverride(frontmatter, this.pluginSettingsComponent.settings.autoRefreshFrontmatterPropertyName);
  }

  private handleAutoRefreshEvents(events: readonly AutoRefreshEvent[]): void {
    const enabledEvents = events.filter(($event) => this.isAutoRefreshEventEnabled($event));
    if (enabledEvents.length === 0) {
      return;
    }

    if (this._isAutoRefreshPaused) {
      for (const $event of enabledEvents) {
        this.autoRefreshEventsMissedWhilePaused.add($event);
      }
      return;
    }

    invokeAsyncSafely(() => this.refreshViews((view) => this.isMatchingAutoRefreshEvents(view, enabledEvents) && this.canAutoRefreshView(view)));
  }

  private handleLayoutChange(): void {
    const itemView = this.app.workspace.getActiveViewOfType(ItemView);
    if (!itemView || this.itemViews.has(itemView)) {
      return;
    }
    this.itemViews.add(itemView);

    const buttonEl = itemView.addAction('refresh-cw', 'Refresh view', convertAsyncToSync(async () => this.refreshView(itemView)));

    this.register(() => {
      buttonEl.remove();
    });
  }

  private handleModify(file: TAbstractFile): void {
    if (!this.pluginSettingsComponent.settings.shouldAutoRefreshOnFileChange || !isFile(file)) {
      return;
    }

    if (this._isAutoRefreshPaused) {
      this.filePathsModifiedWhilePaused.add(file.path);
      return;
    }

    invokeAsyncSafely(() => this.refreshViews((view) => view instanceof FileView && view.file === file && this.canAutoRefreshView(view)));
  }

  private isAutoRefreshEventEnabled($event: AutoRefreshEvent): boolean {
    const settings = this.pluginSettingsComponent.settings;
    return $event === AutoRefreshEvent.DayChange ? settings.shouldAutoRefreshOnDayChange : settings.shouldAutoRefreshOnWindowFocus;
  }

  /**
   * Whether any of the events refreshes the view. They follow the auto refresh mode. When it is `Off`, a day change
   * covers every open view, so a background tab does not keep yesterday's content, and a window focus every visible one.
   *
   * @param view - The view.
   * @param events - The events.
   * @returns Whether to refresh the view.
   */
  private isMatchingAutoRefreshEvents(view: View, events: readonly AutoRefreshEvent[]): boolean {
    if (events.length === 0) {
      return false;
    }

    if (this.pluginSettingsComponent.settings.autoRefreshMode !== AutoRefreshMode.Off) {
      return this.isMatchingAutoRefreshMode(view);
    }

    return events.includes(AutoRefreshEvent.DayChange) || this.isVisibleView(view);
  }

  private isMatchingAutoRefreshMode(view: View): boolean {
    switch (this.pluginSettingsComponent.settings.autoRefreshMode) {
      case AutoRefreshMode.ActiveView: {
        return view === this.app.workspace.getActiveViewOfType(View);
      }
      case AutoRefreshMode.AllOpenViews: {
        return true;
      }
      case AutoRefreshMode.AllVisibleViews: {
        return view.leaf.isVisible();
      }
      case AutoRefreshMode.Off: {
        return false;
      }
      default: {
        return false;
      }
    }
  }

  private isVisibleView(view: View): boolean {
    return view.leaf.isVisible();
  }

  private async loadDeferredViews(): Promise<void> {
    if (!this.pluginSettingsComponent.settings.shouldLoadDeferredViewsOnStart) {
      return;
    }

    const DELAY_IN_MILLISECONDS = 100;
    await sleep(DELAY_IN_MILLISECONDS);

    const leaves = this.getLeaves(() => true);
    const promises = leaves.map((leaf) => leaf.loadIfDeferred());
    await Promise.all(promises);
  }

  private async refreshViews(checkView: (view: View) => boolean): Promise<void> {
    const leaves = this.getLeaves((leaf) => checkView(leaf.view));

    await this.executeKeepingFocus(async () => {
      const promises = leaves.map((leaf) => this.refreshView(leaf.view));
      await Promise.all(promises);
    });
  }

  private registerAutoRefreshTimer(): void {
    const MILLISECONDS_IN_SECOND = 1000;
    if (this.autoRefreshIntervalId) {
      window.clearInterval(this.autoRefreshIntervalId);
      this.autoRefreshIntervalId = null;
    }

    if (this.pluginSettingsComponent.settings.autoRefreshMode === AutoRefreshMode.Off) {
      return;
    }

    this.autoRefreshIntervalId = window.setInterval(
      () => {
        if (this._isAutoRefreshPaused) {
          return;
        }

        invokeAsyncSafely(() => this.refreshViews((view) => this.isMatchingAutoRefreshMode(view) && this.canAutoRefreshView(view)));
      },
      this.pluginSettingsComponent.settings.autoRefreshIntervalInSeconds * MILLISECONDS_IN_SECOND
    );

    this.registerInterval(this.autoRefreshIntervalId);
  }
}
