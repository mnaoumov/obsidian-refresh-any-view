/**
 * @file
 *
 * The status-bar indicator that shows whether automatic refresh is paused, and pauses or resumes it on click.
 *
 * Ported from `Dataview Toggle` (https://github.com/p1tt1/obsidian-dataview-toggle), its status-bar item in
 * `src/main.ts` and `statusBarText` in `src/toggle.ts`, and generalized from `Dataview` to this plugin's own
 * automatic refresh. The full MIT notice is in `command-handlers/toggle-auto-refresh-pause-command-handler.ts`.
 *
 * Copyright (c) 2026 p1tt1
 */

import { registerAsyncEvent } from '@mnaoumov/obsidian-lib/components/async-events-component';
import { ComponentEx } from '@mnaoumov/obsidian-lib/components/component-ex';
import { convertAsyncToSync } from '@mnaoumov/typescript-lib/async';

import type { PluginSettingsComponent } from './plugin-settings-component.ts';
import type { RefreshAnyViewComponent } from './refresh-any-view-component.ts';

interface AutoRefreshStatusBarComponentConstructorParams {
  readonly pluginSettingsComponent: PluginSettingsComponent;
  readonly refreshAnyViewComponent: RefreshAnyViewComponent;
  readonly statusBarItemEl: HTMLElement;
}

/**
 * Shows `Auto refresh: on` or `Auto refresh: paused` in the status bar while automatic refresh is configured or
 * paused, and hides itself otherwise. A click pauses or resumes automatic refresh.
 */
export class AutoRefreshStatusBarComponent extends ComponentEx {
  private readonly pluginSettingsComponent: PluginSettingsComponent;
  private readonly refreshAnyViewComponent: RefreshAnyViewComponent;
  private readonly statusBarItemEl: HTMLElement;

  public constructor(params: AutoRefreshStatusBarComponentConstructorParams) {
    super();
    this.pluginSettingsComponent = params.pluginSettingsComponent;
    this.refreshAnyViewComponent = params.refreshAnyViewComponent;
    this.statusBarItemEl = params.statusBarItemEl;
  }

  public override onload(): void {
    super.onload();
    this.statusBarItemEl.addClass('mod-clickable');
    this.registerDomEvent(
      this.statusBarItemEl,
      'click',
      convertAsyncToSync(async () => this.refreshAnyViewComponent.toggleAutoRefreshPause())
    );
    this.register(this.refreshAnyViewComponent.onAutoRefreshPauseChange(this.update.bind(this)));
    registerAsyncEvent(
      this,
      this.pluginSettingsComponent.on('saveSettings', () => {
        this.update();
      })
    );
    this.update();
  }

  public override onunload(): void {
    super.onunload();
    this.statusBarItemEl.remove();
  }

  private update(): void {
    const isPaused = this.refreshAnyViewComponent.isAutoRefreshPaused;
    this.statusBarItemEl.toggle(isPaused || this.refreshAnyViewComponent.isAutoRefreshConfigured());
    this.statusBarItemEl.setText(isPaused ? 'Auto refresh: paused' : 'Auto refresh: on');
    this.statusBarItemEl.setAttribute('aria-label', isPaused ? 'Click to resume auto refresh' : 'Click to pause auto refresh');
  }
}
