import type { CommandHandler } from '@mnaoumov/obsidian-lib/command-handlers/command-handler';
import type { DisposableEx } from '@mnaoumov/typescript-lib/disposable';
import type {
  App as AppOriginal,
  PluginManifest
} from 'obsidian';

import { CommandHandlerComponent } from '@mnaoumov/obsidian-lib/command-handlers/command-handler-component';
import { OpenBugReportCommandHandler } from '@mnaoumov/obsidian-lib/command-handlers/open-bug-report-command-handler';
import { OpenDemoVaultCommandHandler } from '@mnaoumov/obsidian-lib/command-handlers/open-demo-vault-command-handler';
import { OpenDiscussionCommandHandler } from '@mnaoumov/obsidian-lib/command-handlers/open-discussion-command-handler';
import { OpenFeatureRequestCommandHandler } from '@mnaoumov/obsidian-lib/command-handlers/open-feature-request-command-handler';
import { PluginSettingsTabComponent } from '@mnaoumov/obsidian-lib/components/plugin-settings-tab-component';
import { castTo } from '@mnaoumov/typescript-lib/object-utils';
import { strictProxy } from '@mnaoumov/typescript-test-toolkit/strict-proxy';
import { App } from 'obsidian-test-mocks/obsidian';
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi
} from 'vitest';

import type { RefreshAnyViewComponent } from './refresh-any-view-component.ts';

import { AutoRefreshStatusBarComponent } from './auto-refresh-status-bar-component.ts';
import { CopyActiveViewTypeCommandHandler } from './command-handlers/copy-active-view-type-command-handler.ts';
import { RefreshActiveViewCommandHandler } from './command-handlers/refresh-active-view-command-handler.ts';
import { RefreshAllOpenViewsCommandHandler } from './command-handlers/refresh-all-open-views-command-handler.ts';
import { RefreshAllVisibleViewsCommandHandler } from './command-handlers/refresh-all-visible-views-command-handler.ts';
import { ToggleAutoRefreshPauseCommandHandler } from './command-handlers/toggle-auto-refresh-pause-command-handler.ts';
import { Plugin } from './plugin.ts';
import { RefreshAnyViewComponent as RefreshAnyViewComponentImport } from './refresh-any-view-component.ts';

// The obsidian-lib COLLABORATOR components added via `addChild` must be loadable (`addChild` eager-loads them).
// We don't need their real behavior here, so stub each as a thin loadable `Component` (allowed double).
interface ObsidianComponentModule {
  readonly Component: new () => object;
}

async function loadableComponentStub(): Promise<ReturnType<typeof vi.fn>> {
  const { Component } = await vi.importActual<ObsidianComponentModule>('obsidian');
  // Vitest requires a non-arrow function for a mock invoked with `new`; it must return a fresh real
  // `Component` so the test-mocks `Component` constructor's strict proxy is not routed through the mock.
  // eslint-disable-next-line prefer-arrow-callback -- vitest needs a non-arrow fn for `new`.
  return vi.fn(function componentStub() {
    return new Component();
  });
}

vi.mock('@mnaoumov/obsidian-lib/components/plugin-settings-tab-component', async () => ({
  PluginSettingsTabComponent: await loadableComponentStub()
}));

// `PluginDataHandler` and `PluginEventSourceImpl` are NOT stubbed: the base builds its own settings component out of them during `onload`, and that component really calls
// `pluginEventSource.on`, so a bare `vi.fn()` double makes the base throw before `onloadImpl` runs.

// The plugin's OWN sibling modules (allowed doubles). `PluginSettingsComponent` and
// `RefreshAnyViewComponent` are `addChild`ed, so they must be loadable `Component`s.
vi.mock('./plugin-settings-component.ts', async () => ({
  PluginSettingsComponent: await loadableComponentStub()
}));

vi.mock('./refresh-any-view-component.ts', async () => ({
  RefreshAnyViewComponent: await loadableComponentStub()
}));

vi.mock('./auto-refresh-status-bar-component.ts', async () => ({
  AutoRefreshStatusBarComponent: await loadableComponentStub()
}));

vi.mock('./plugin-settings-tab.ts', () => ({
  PluginSettingsTab: vi.fn()
}));

interface AutoRefreshStatusBarComponentParams extends RefreshAnyViewComponentHolder {
  readonly statusBarItemEl: HTMLElement;
}

interface RefreshAnyViewComponentHolder {
  readonly refreshAnyViewComponent: RefreshAnyViewComponent;
}

vi.mock('./command-handlers/copy-active-view-type-command-handler.ts', () => ({
  CopyActiveViewTypeCommandHandler: vi.fn()
}));

vi.mock('./command-handlers/refresh-active-view-command-handler.ts', () => ({
  RefreshActiveViewCommandHandler: vi.fn()
}));

vi.mock('./command-handlers/refresh-all-open-views-command-handler.ts', () => ({
  RefreshAllOpenViewsCommandHandler: vi.fn()
}));

vi.mock('./command-handlers/refresh-all-visible-views-command-handler.ts', () => ({
  RefreshAllVisibleViewsCommandHandler: vi.fn()
}));

vi.mock('./command-handlers/toggle-auto-refresh-pause-command-handler.ts', () => ({
  ToggleAutoRefreshPauseCommandHandler: vi.fn()
}));

vi.mock('@mnaoumov/obsidian-lib/command-handlers/open-demo-vault-command-handler', () => ({
  OpenDemoVaultCommandHandler: vi.fn()
}));

// The base pre-wires `commandHandlerComponent`; stub its `registerCommandHandlers` so the plugin's registration is asserted without exercising the mocked command handlers.
vi.spyOn(CommandHandlerComponent.prototype, 'registerCommandHandlers').mockResolvedValue(strictProxy<DisposableEx>({}));

const manifest: PluginManifest = {
  author: 'test',
  description: 'test',
  id: 'refresh-preview',
  minAppVersion: '1.0.0',
  name: 'Refresh any view',
  version: '1.0.0'
};

let app: AppOriginal;
let loadedPlugin: Plugin | undefined;

describe('Plugin', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    const appMock = App.createConfigured__();
    appMock.workspace.onLayoutReady = vi.fn((callback: () => void) => {
      callback();
    });
    app = appMock.asOriginalType__();
  });

  afterEach(() => {
    loadedPlugin?.unload();
    loadedPlugin = undefined;
  });

  it('should wire the RefreshAnyViewComponent into all four command handlers', async () => {
    await createLoadedPlugin();

    buildPluginCommandHandlers();
    const refreshAnyViewComponent = castTo<RefreshAnyViewComponent>(vi.mocked(RefreshAnyViewComponentImport).mock.results[0]?.value);
    expect(refreshAnyViewComponent).toBeDefined();

    for (
      const HandlerClass of [
        RefreshActiveViewCommandHandler,
        RefreshAllVisibleViewsCommandHandler,
        RefreshAllOpenViewsCommandHandler,
        ToggleAutoRefreshPauseCommandHandler
      ]
    ) {
      // The factory runs once per menu surface, so a handler is
      // constructed more than once by design.
      expect(vi.mocked(HandlerClass)).toHaveBeenCalled();
      const params = castTo<RefreshAnyViewComponentHolder>(vi.mocked(HandlerClass).mock.calls[0]?.[0]);
      expect(params.refreshAnyViewComponent).toBe(refreshAnyViewComponent);
    }
  });

  it('should wire the RefreshAnyViewComponent and a status-bar item into the status-bar component', async () => {
    await createLoadedPlugin();

    const refreshAnyViewComponent = vi.mocked(RefreshAnyViewComponentImport).mock.results[0]?.value as unknown;
    const params = castTo<AutoRefreshStatusBarComponentParams>(vi.mocked(AutoRefreshStatusBarComponent).mock.calls[0]?.[0]);
    expect(params.refreshAnyViewComponent).toBe(refreshAnyViewComponent);
    expect(params.statusBarItemEl).toBeInstanceOf(HTMLElement);
  });

  it('should register its six command handlers with the command handler component', async () => {
    await createLoadedPlugin();

    // The base separately auto-registers its own handler, so assert the plugin's own registration by its six handlers rather than the total call count.
    expect(buildPluginCommandHandlers()).toStrictEqual([
      expect.any(RefreshActiveViewCommandHandler),
      expect.any(RefreshAllVisibleViewsCommandHandler),
      expect.any(RefreshAllOpenViewsCommandHandler),
      expect.any(ToggleAutoRefreshPauseCommandHandler),
      expect.any(CopyActiveViewTypeCommandHandler),
      expect.any(OpenDemoVaultCommandHandler)
    ]);
  });

  it('should let the settings tab switch the commands in the command palette', async () => {
    await createLoadedPlugin();

    const params = vi.mocked(PluginSettingsTabComponent).mock.calls[0]?.[0];
    expect(params?.commandHandlerComponent).toBeInstanceOf(CommandHandlerComponent);
    expect(params?.gitHubRepo).toBe('mnaoumov/obsidian-refresh-any-view');
  });

  it('should register the Report a bug, Request a feature and Start a discussion commands', async () => {
    await createLoadedPlugin();

    const commandHandlers = buildCommandHandlerBatches().flat();
    for (const HandlerClass of [OpenBugReportCommandHandler, OpenFeatureRequestCommandHandler, OpenDiscussionCommandHandler]) {
      expect(commandHandlers.filter((commandHandler) => commandHandler instanceof HandlerClass)).toHaveLength(1);
    }
  });
});

function buildCommandHandlerBatches(): CommandHandler[][] {
  return vi.mocked(CommandHandlerComponent.prototype.registerCommandHandlers).mock.calls
    .map(([commandHandlerFactory]) => commandHandlerFactory());
}

// `registerCommandHandlers` takes a factory, and the base registers its
// own handlers through the same spy — so pick the plugin's own factory by what it builds.
function buildPluginCommandHandlers(): CommandHandler[] {
  const pluginCommandHandlers = buildCommandHandlerBatches().find((commandHandlers) => commandHandlers.some((commandHandler) => commandHandler instanceof RefreshActiveViewCommandHandler));
  if (!pluginCommandHandlers) {
    throw new Error('The plugin did not register its own command handlers.');
  }
  return pluginCommandHandlers;
}

async function createLoadedPlugin(): Promise<Plugin> {
  const plugin = new Plugin(app, manifest);
  await plugin.onload();
  loadedPlugin = plugin;
  return plugin;
}
