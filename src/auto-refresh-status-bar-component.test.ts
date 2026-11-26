import { noopAsync } from '@mnaoumov/typescript-lib/function';
import { castTo } from '@mnaoumov/typescript-lib/object-utils';
import { waitForAllAsyncOperations } from '@mnaoumov/typescript-test-toolkit/async-operation-tracking';
import { strictProxy } from '@mnaoumov/typescript-test-toolkit/strict-proxy';
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi
} from 'vitest';

import type { PluginSettingsComponent } from './plugin-settings-component.ts';
import type { RefreshAnyViewComponent } from './refresh-any-view-component.ts';

import { AutoRefreshStatusBarComponent } from './auto-refresh-status-bar-component.ts';

let isConfigured: boolean;
let isPaused: boolean;
let pauseChangeListener: (() => void) | undefined;
let saveSettingsCallback: (() => void) | undefined;
let removeListener: ReturnType<typeof vi.fn>;
let toggleAutoRefreshPause: ReturnType<typeof vi.fn>;
let statusBarItemEl: HTMLElement;
let component: AutoRefreshStatusBarComponent | undefined;

describe('AutoRefreshStatusBarComponent', () => {
  beforeEach(() => {
    isConfigured = true;
    isPaused = false;
    pauseChangeListener = undefined;
    saveSettingsCallback = undefined;
    removeListener = vi.fn();
    toggleAutoRefreshPause = vi.fn((): Promise<void> => {
      isPaused = !isPaused;
      pauseChangeListener?.();
      return noopAsync();
    });
    statusBarItemEl = activeDocument.body.createDiv();
  });

  afterEach(() => {
    component?.unload();
    component = undefined;
    statusBarItemEl.remove();
  });

  it('should show the running state while auto refresh is configured', () => {
    createLoadedComponent();
    expect(statusBarItemEl.textContent).toBe('Auto refresh: on');
    expect(statusBarItemEl.getAttribute('aria-label')).toBe('Click to pause auto refresh');
    expect(statusBarItemEl.hasClass('mod-clickable')).toBe(true);
    expect(statusBarItemEl.style.display).not.toBe('none');
  });

  it('should hide while nothing is configured and nothing is paused', () => {
    isConfigured = false;
    createLoadedComponent();
    expect(statusBarItemEl.style.display).toBe('none');
  });

  it('should toggle the pause on click and show the paused state', async () => {
    createLoadedComponent();
    statusBarItemEl.click();
    await waitForAllAsyncOperations();

    expect(toggleAutoRefreshPause).toHaveBeenCalledTimes(1);
    expect(statusBarItemEl.textContent).toBe('Auto refresh: paused');
    expect(statusBarItemEl.getAttribute('aria-label')).toBe('Click to resume auto refresh');
  });

  it('should stay shown while paused even with nothing configured', async () => {
    createLoadedComponent();
    isConfigured = false;
    statusBarItemEl.click();
    await waitForAllAsyncOperations();
    expect(statusBarItemEl.style.display).not.toBe('none');
  });

  it('should update when the settings are saved', () => {
    createLoadedComponent();
    isConfigured = false;
    saveSettingsCallback?.();
    expect(statusBarItemEl.style.display).toBe('none');
  });

  it('should remove its listener and its element on unload', () => {
    const loaded = createLoadedComponent();
    loaded.unload();
    component = undefined;
    expect(removeListener).toHaveBeenCalled();
    expect(statusBarItemEl.isConnected).toBe(false);
  });
});

function createLoadedComponent(): AutoRefreshStatusBarComponent {
  component = new AutoRefreshStatusBarComponent({
    pluginSettingsComponent: strictProxy<PluginSettingsComponent>({
      on: castTo<PluginSettingsComponent['on']>((_name: string, callback: () => void) => {
        saveSettingsCallback = callback;
        return { asyncEventSource: { offref: vi.fn() } };
      })
    }),
    refreshAnyViewComponent: strictProxy<RefreshAnyViewComponent>({
      isAutoRefreshConfigured: () => isConfigured,
      get isAutoRefreshPaused(): boolean {
        return isPaused;
      },
      onAutoRefreshPauseChange: (listener: () => void): () => void => {
        pauseChangeListener = listener;
        return castTo<() => void>(removeListener);
      },
      toggleAutoRefreshPause: castTo<() => Promise<void>>(toggleAutoRefreshPause)
    }),
    statusBarItemEl
  });
  component.load();
  return component;
}
