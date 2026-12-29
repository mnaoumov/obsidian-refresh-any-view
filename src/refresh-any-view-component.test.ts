import type { PluginNoticeComponent } from '@mnaoumov/obsidian-lib/components/plugin-notice-component';
import type {
  App as AppOriginal,
  TAbstractFile,
  View as ViewOriginal,
  WorkspaceLeaf as WorkspaceLeafOriginal
} from 'obsidian';

import {
  noop,
  noopAsync
} from '@mnaoumov/typescript-lib/function';
import { castTo } from '@mnaoumov/typescript-lib/object-utils';
import { waitForAllAsyncOperations } from '@mnaoumov/typescript-test-toolkit/async-operation-tracking';
import { strictProxy } from '@mnaoumov/typescript-test-toolkit/strict-proxy';
import {
  App,
  FileView,
  ItemView,
  MarkdownView,
  TextFileView,
  WorkspaceLeaf
} from 'obsidian-test-mocks/obsidian';
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi
} from 'vitest';

import type { PluginSettingsComponent } from './plugin-settings-component.ts';
import type { ViewTypeDisplay } from './view-type-display.ts';

import { AutoRefreshEvent } from './auto-refresh-event-component.ts';
import {
  AutoRefreshMode,
  PluginSettings
} from './plugin-settings.ts';
import { RefreshAnyViewComponent } from './refresh-any-view-component.ts';

// `getCacheSafe` and `isFile` are obsidian-lib utilities. Stubbing their RETURN VALUE (not their algorithm)
// is an allowed test double — the component's branches that depend on them are what we exercise.
const mockGetCacheSafe = vi.fn((): Promise<undefined> => Promise.resolve(undefined));
vi.mock('@mnaoumov/obsidian-lib/metadata-cache', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@mnaoumov/obsidian-lib/metadata-cache')>()),
  getCacheSafe: (...$arguments: unknown[]): Promise<undefined> => mockGetCacheSafe(...castTo<[]>($arguments))
}));

const isFileMock = vi.fn((_file: unknown): boolean => true);
vi.mock('@mnaoumov/obsidian-lib/file-system', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@mnaoumov/obsidian-lib/file-system')>()),
  isFile: (file: unknown): boolean => isFileMock(file)
}));

// The component's OWN settings collaborator. It is passed via the constructor (not `addChild`ed), so a
// strict-proxy stub carrying a controllable `settings` object and an `on` method that captures the
// `saveSettings` callback is sufficient.
const mockSettings = new PluginSettings();
let capturedSaveSettingsCallback: (() => Promise<void>) | undefined;
const showNotice = vi.fn();
const onSaveSettings = vi.fn((_name: string, callback: () => Promise<void>) => {
  capturedSaveSettingsCallback = callback;
  return { asyncEventSource: { offref: vi.fn() } };
});

// The test-mocks view classes are runtime-concrete but typed `abstract` (mirroring Obsidian). Cast to a
// concrete constructor so the test can instantiate real instances for the source's `instanceof` checks.
const TextFileViewClass = castTo<new (leaf: WorkspaceLeaf) => TextFileView>(TextFileView);
const MarkdownViewClass = castTo<new (leaf: WorkspaceLeaf) => MarkdownView>(MarkdownView);
const FileViewClass = castTo<new (leaf: WorkspaceLeaf) => FileView>(FileView);
const ItemViewClass = castTo<new (leaf: WorkspaceLeaf) => ItemView>(ItemView);

// --- Component private surface (sanctioned `castTo<Testable>` access) ---

type AddActionFunction = (icon: string, title: string, callback: () => void) => HTMLElement;

interface LeafStubSpec {
  readonly isDeferred?: boolean;
  readonly isVisible?: boolean;
  readonly loadIfDeferred?: () => Promise<void>;
  readonly rebuildView?: () => Promise<void>;
  readonly view?: ViewOriginal;
}

interface Testable {
  readonly canAutoRefreshView: (view: ViewOriginal) => boolean;
  readonly executeKeepingFocus: (callback: () => Promise<void>) => Promise<void>;
  readonly handleAutoRefreshEvents: (events: readonly AutoRefreshEvent[]) => void;
  readonly handleLayoutChange: () => void;
  readonly handleModify: (file: TAbstractFile) => void;
  readonly isMatchingAutoRefreshMode: (view: ViewOriginal) => boolean;
  readonly isVisibleView: (view: ViewOriginal) => boolean;
  readonly loadDeferredViews: () => Promise<void>;
  readonly onLayoutReady: () => Promise<void>;
  readonly refreshViews: (checkView: (view: ViewOriginal) => boolean) => Promise<void>;
  readonly registerAutoRefreshTimer: () => void;
}

interface ViewStubMembers {
  readonly containerEl?: HTMLElement;
  readonly getMode?: () => string;
  readonly getViewType?: () => string;
}

/**
 * The prototype slot this component patches.
 *
 * obsidian-test-mocks 5 removed its `onOpenTabHeaderMenu` bridge, which was an inert no-op with nothing
 * behind it, so reading it throws again. Obsidian really does have the method and this component really
 * does patch it, so the tests supply the same no-op for the patch to wrap and chain to.
 */
interface WorkspaceLeafPrototypeTestable {
  // eslint-disable-next-line typescript-dev-toolkit/readonly-interface-members -- Tests install and remove the prototype hook around each test.
  onOpenTabHeaderMenu?: (this: void, $event: MouseEvent, parentEl: HTMLElement) => void;
}

let app: AppOriginal;
let appMock: App;
let loadedComponent: RefreshAnyViewComponent | undefined;
let onWorkspace: ReturnType<typeof vi.fn>;
let onVault: ReturnType<typeof vi.fn>;
let onLayoutReady: ReturnType<typeof vi.fn>;
let getActiveViewOfType: ReturnType<typeof vi.fn>;
let iterateAllLeaves: ReturnType<typeof vi.fn>;
let pluginSettingsComponent: PluginSettingsComponent;

describe('RefreshAnyViewComponent', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    capturedSaveSettingsCallback = undefined;
    resetSettings();

    onWorkspace = vi.fn(() => ({ id: 'workspace-event-ref' }));
    onVault = vi.fn(() => ({ id: 'vault-event-ref' }));
    onLayoutReady = vi.fn();
    getActiveViewOfType = vi.fn(() => null);
    iterateAllLeaves = vi.fn();

    appMock = App.createConfigured__();
    castTo<WorkspaceLeafPrototypeTestable>(WorkspaceLeaf.prototype).onOpenTabHeaderMenu = noop;
    appMock.workspace.onLayoutReady = castTo<typeof appMock.workspace.onLayoutReady>(onLayoutReady);
    appMock.workspace.on = castTo<typeof appMock.workspace.on>(onWorkspace);
    appMock.workspace.getActiveViewOfType = castTo<typeof appMock.workspace.getActiveViewOfType>(getActiveViewOfType);
    appMock.workspace.iterateAllLeaves = castTo<typeof appMock.workspace.iterateAllLeaves>(iterateAllLeaves);
    appMock.vault.on = castTo<typeof appMock.vault.on>(onVault);
    app = appMock.asOriginalType__();

    pluginSettingsComponent = strictProxy<PluginSettingsComponent>({
      on: castTo<PluginSettingsComponent['on']>(onSaveSettings),
      settings: mockSettings
    });
  });

  afterEach(() => {
    // Unload the loaded component so the real monkey-around patch its `onLayoutReady` installs on
    // `WorkspaceLeaf.prototype` is removed, preventing cross-test prototype-patch leakage.
    loadedComponent?.unload();
    loadedComponent = undefined;
    delete castTo<WorkspaceLeafPrototypeTestable>(WorkspaceLeaf.prototype).onOpenTabHeaderMenu;
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  describe('onload', () => {
    it('should register the layout-change event', () => {
      createLoadedComponent();
      expect(onWorkspace).toHaveBeenCalledWith('layout-change', expect.any(Function));
    });

    it('should register the layout-ready handler via the base class', () => {
      createLoadedComponent();
      expect(onLayoutReady).toHaveBeenCalledWith(expect.any(Function));
    });
  });

  describe('getActiveView', () => {
    it('should return the active view from the workspace', () => {
      const component = createLoadedComponent();
      const view = strictProxy<ViewOriginal>({});
      getActiveViewOfType.mockReturnValue(view);
      expect(component.getActiveView()).toBe(view);
    });

    it('should return null when there is no active view', () => {
      const component = createLoadedComponent();
      getActiveViewOfType.mockReturnValue(null);
      expect(component.getActiveView()).toBeNull();
    });
  });

  describe('refreshAllOpenViews', () => {
    it('should rebuild every open view (condition always true)', async () => {
      const component = createLoadedComponent();
      const rebuildView = vi.fn(asyncNoop);
      const leaf = createLeafStub({ rebuildView });
      leaf.view = createGenericView({}, leaf);
      iterateAllLeaves.mockImplementation((callback: (leaf: WorkspaceLeafOriginal) => void) => {
        callback(leaf);
      });

      await component.refreshAllOpenViews();
      expect(rebuildView).toHaveBeenCalled();
    });
  });

  describe('refreshAllVisibleViews', () => {
    it('should skip non-visible leaves', async () => {
      const component = createLoadedComponent();
      const rebuildView = vi.fn(asyncNoop);
      const leaf = createLeafStub({ isVisible: false, rebuildView });
      leaf.view = createGenericView({}, leaf);
      iterateAllLeaves.mockImplementation((callback: (leaf: WorkspaceLeafOriginal) => void) => {
        callback(leaf);
      });

      await component.refreshAllVisibleViews();
      expect(rebuildView).not.toHaveBeenCalled();
      expect(iterateAllLeaves).toHaveBeenCalled();
    });

    it('should rebuild visible leaves', async () => {
      const component = createLoadedComponent();
      const rebuildView = vi.fn(asyncNoop);
      const leaf = createLeafStub({ isVisible: true, rebuildView });
      leaf.view = createGenericView({}, leaf);
      iterateAllLeaves.mockImplementation((callback: (leaf: WorkspaceLeafOriginal) => void) => {
        callback(leaf);
      });

      await component.refreshAllVisibleViews();
      expect(rebuildView).toHaveBeenCalled();
    });
  });

  describe('refreshView', () => {
    it('should load and rebuild a generic view', async () => {
      const component = createLoadedComponent();
      const loadIfDeferred = vi.fn(asyncNoop);
      const rebuildView = vi.fn(asyncNoop);
      const leaf = createLeafStub({ loadIfDeferred, rebuildView });
      const view = createGenericView({}, leaf);

      await component.refreshView(view);
      expect(loadIfDeferred).toHaveBeenCalled();
      expect(rebuildView).toHaveBeenCalled();
    });

    it('should save a dirty TextFileView before rebuilding', async () => {
      const component = createLoadedComponent();
      const save = vi.fn(asyncNoop);
      const leaf = createLeafStub({});
      const view = createTextFileView({ dirty: true, save }, leaf);

      await component.refreshView(view);
      expect(save).toHaveBeenCalled();
    });

    it('should not save a clean TextFileView', async () => {
      const component = createLoadedComponent();
      const save = vi.fn(asyncNoop);
      const leaf = createLeafStub({});
      const view = createTextFileView({ dirty: false, save }, leaf);

      await component.refreshView(view);
      expect(save).not.toHaveBeenCalled();
    });

    it('should rerender in preview mode when quick refresh is enabled', async () => {
      const component = createLoadedComponent();
      mockSettings.shouldUseQuickMarkdownViewRefresh = true;
      const rerender = vi.fn();
      const rebuildView = vi.fn(asyncNoop);
      const leaf = createLeafStub({ rebuildView });
      const view = createMarkdownView({ mode: 'preview', rerender }, leaf);

      await component.refreshView(view);
      expect(rerender).toHaveBeenCalledWith(true);
      expect(rebuildView).not.toHaveBeenCalled();
    });

    it('should rebuild in preview mode when quick refresh is disabled', async () => {
      const component = createLoadedComponent();
      mockSettings.shouldUseQuickMarkdownViewRefresh = false;
      const rerender = vi.fn();
      const rebuildView = vi.fn(asyncNoop);
      const leaf = createLeafStub({ rebuildView });
      const view = createMarkdownView({ mode: 'preview', rerender }, leaf);

      await component.refreshView(view);
      expect(rebuildView).toHaveBeenCalled();
      expect(rerender).not.toHaveBeenCalled();
    });

    it('should dispatch editor changes in source mode when quick refresh is enabled', async () => {
      const component = createLoadedComponent();
      mockSettings.shouldUseQuickMarkdownViewRefresh = true;
      const dispatch = vi.fn();
      const rebuildView = vi.fn(asyncNoop);
      const leaf = createLeafStub({ rebuildView });
      const view = createMarkdownView({ dispatch, mode: 'source' }, leaf);

      await component.refreshView(view);
      expect(dispatch).toHaveBeenCalled();
      expect(rebuildView).not.toHaveBeenCalled();
    });

    it('should rebuild in source mode when quick refresh is disabled', async () => {
      const component = createLoadedComponent();
      mockSettings.shouldUseQuickMarkdownViewRefresh = false;
      const rebuildView = vi.fn(asyncNoop);
      const leaf = createLeafStub({ rebuildView });
      const view = createMarkdownView({ mode: 'source' }, leaf);

      await component.refreshView(view);
      expect(rebuildView).toHaveBeenCalled();
    });

    it('should refresh the metadata cache when a MarkdownView has a file', async () => {
      const component = createLoadedComponent();
      mockSettings.shouldUseQuickMarkdownViewRefresh = false;
      const rebuildView = vi.fn(asyncNoop);
      const leaf = createLeafStub({ rebuildView });
      const view = createMarkdownView({ file: { path: 'test.md' }, mode: 'source' }, leaf);

      await component.refreshView(view);
      expect(mockGetCacheSafe).toHaveBeenCalled();
    });
  });

  describe('handleLayoutChange', () => {
    it('should do nothing when there is no active item view', () => {
      const component = createLoadedComponent();
      getActiveViewOfType.mockReturnValue(null);

      testable(component).handleLayoutChange();
      expect(getActiveViewOfType).toHaveBeenCalled();
    });

    it('should add a refresh action for a new item view', () => {
      const component = createLoadedComponent();
      const addAction = vi.fn((): HTMLElement => activeWindow.createEl('button'));
      const itemView = createItemView({ addAction });
      getActiveViewOfType.mockReturnValue(itemView);

      testable(component).handleLayoutChange();
      expect(addAction).toHaveBeenCalledWith('refresh-cw', 'Refresh view', expect.any(Function));
    });

    it('should not add a duplicate action for the same item view', () => {
      const component = createLoadedComponent();
      const addAction = vi.fn((): HTMLElement => activeWindow.createEl('button'));
      const itemView = createItemView({ addAction });
      getActiveViewOfType.mockReturnValue(itemView);

      testable(component).handleLayoutChange();
      testable(component).handleLayoutChange();
      expect(addAction).toHaveBeenCalledTimes(1);
    });

    it('should refresh the view when the action button is clicked', async () => {
      const component = createLoadedComponent();
      const rebuildView = vi.fn(asyncNoop);
      const leaf = createLeafStub({ rebuildView });
      let capturedAction: (() => void) | undefined;
      const addAction = vi.fn((_icon: string, _title: string, callback: () => void): HTMLElement => {
        capturedAction = callback;
        return activeWindow.createEl('button');
      });
      const itemView = createItemView({ addAction, leaf });
      getActiveViewOfType.mockReturnValue(itemView);

      testable(component).handleLayoutChange();
      capturedAction?.();
      await vi.waitFor(() => {
        expect(rebuildView).toHaveBeenCalled();
      });
    });

    it('should remove the action button on cleanup', () => {
      const component = createLoadedComponent();
      const button = activeWindow.createEl('button');
      activeDocument.body.append(button);
      const removeSpy = vi.spyOn(button, 'remove');
      const addAction = vi.fn((): HTMLElement => button);
      const itemView = createItemView({ addAction });
      getActiveViewOfType.mockReturnValue(itemView);

      let capturedCleanup: (() => void) | undefined;
      vi.spyOn(component, 'register').mockImplementation((cleanup: () => void) => {
        capturedCleanup = cleanup;
      });

      testable(component).handleLayoutChange();
      capturedCleanup?.();
      expect(removeSpy).toHaveBeenCalled();
    });
  });

  describe('handleModify', () => {
    it('should do nothing when auto-refresh on file change is disabled', () => {
      const component = createLoadedComponent();
      mockSettings.shouldAutoRefreshOnFileChange = false;

      testable(component).handleModify(castTo<TAbstractFile>({ path: 'test.md' }));
      expect(iterateAllLeaves).not.toHaveBeenCalled();
    });

    it('should do nothing when the modified target is not a file', () => {
      const component = createLoadedComponent();
      mockSettings.shouldAutoRefreshOnFileChange = true;
      isFileMock.mockReturnValue(false);

      testable(component).handleModify(castTo<TAbstractFile>({ path: 'folder' }));
      expect(iterateAllLeaves).not.toHaveBeenCalled();
    });

    it('should refresh matching FileViews when an open file is modified', async () => {
      const component = createLoadedComponent();
      mockSettings.shouldAutoRefreshOnFileChange = true;
      isFileMock.mockReturnValue(true);
      const sharedFile = castTo<TAbstractFile>({ path: 'test.md' });
      const rebuildView = vi.fn(asyncNoop);
      const leaf = createLeafStub({ rebuildView });
      leaf.view = createFileView({ file: sharedFile, viewType: 'test' }, leaf);
      iterateAllLeaves.mockImplementation((callback: (leaf: WorkspaceLeafOriginal) => void) => {
        callback(leaf);
      });

      testable(component).handleModify(sharedFile);
      await vi.waitFor(() => {
        expect(rebuildView).toHaveBeenCalled();
      });
    });
  });

  describe('isMatchingAutoRefreshMode', () => {
    it('should return false in Off mode', () => {
      const component = createLoadedComponent();
      mockSettings.autoRefreshMode = AutoRefreshMode.Off;
      expect(testable(component).isMatchingAutoRefreshMode(castTo<ViewOriginal>({}))).toBe(false);
    });

    it('should return true for the active view in ActiveView mode', () => {
      const component = createLoadedComponent();
      mockSettings.autoRefreshMode = AutoRefreshMode.ActiveView;
      const view = castTo<ViewOriginal>({});
      getActiveViewOfType.mockReturnValue(view);
      expect(testable(component).isMatchingAutoRefreshMode(view)).toBe(true);
    });

    it('should return false for a non-active view in ActiveView mode', () => {
      const component = createLoadedComponent();
      mockSettings.autoRefreshMode = AutoRefreshMode.ActiveView;
      getActiveViewOfType.mockReturnValue(castTo<ViewOriginal>({}));
      expect(testable(component).isMatchingAutoRefreshMode(castTo<ViewOriginal>({}))).toBe(false);
    });

    it('should return true in AllOpenViews mode', () => {
      const component = createLoadedComponent();
      mockSettings.autoRefreshMode = AutoRefreshMode.AllOpenViews;
      expect(testable(component).isMatchingAutoRefreshMode(castTo<ViewOriginal>({}))).toBe(true);
    });

    it('should return true for a visible view in AllVisibleViews mode', () => {
      const component = createLoadedComponent();
      mockSettings.autoRefreshMode = AutoRefreshMode.AllVisibleViews;
      const view = strictProxy<ViewOriginal>({ leaf: strictProxy<WorkspaceLeafOriginal>({ isVisible: () => true }) });
      expect(testable(component).isMatchingAutoRefreshMode(view)).toBe(true);
    });

    it('should return false for a non-visible view in AllVisibleViews mode', () => {
      const component = createLoadedComponent();
      mockSettings.autoRefreshMode = AutoRefreshMode.AllVisibleViews;
      const view = strictProxy<ViewOriginal>({ leaf: strictProxy<WorkspaceLeafOriginal>({ isVisible: () => false }) });
      expect(testable(component).isMatchingAutoRefreshMode(view)).toBe(false);
    });

    it('should return false for an unknown mode via the default branch', () => {
      const component = createLoadedComponent();
      mockSettings.autoRefreshMode = castTo<AutoRefreshMode>('UnknownMode');
      expect(testable(component).isMatchingAutoRefreshMode(castTo<ViewOriginal>({}))).toBe(false);
    });
  });

  describe('isVisibleView', () => {
    it('should reflect the leaf visibility', () => {
      const component = createLoadedComponent();
      const visibleView = strictProxy<ViewOriginal>({ leaf: strictProxy<WorkspaceLeafOriginal>({ isVisible: () => true }) });
      const hiddenView = strictProxy<ViewOriginal>({ leaf: strictProxy<WorkspaceLeafOriginal>({ isVisible: () => false }) });
      expect(testable(component).isVisibleView(visibleView)).toBe(true);
      expect(testable(component).isVisibleView(hiddenView)).toBe(false);
    });
  });

  describe('canAutoRefreshView', () => {
    it('should return false when the view type is excluded', () => {
      const component = createLoadedComponent();
      mockSettings.includeViewTypesForAutoRefresh = ['other'];
      const view = strictProxy<ViewOriginal>({
        getViewType: () => 'some-type',
        leaf: strictProxy<WorkspaceLeafOriginal>({ isDeferred: false })
      });
      expect(testable(component).canAutoRefreshView(view)).toBe(false);
    });

    it('should return false for a deferred leaf when loading deferred views on auto-refresh is disabled', () => {
      const component = createLoadedComponent();
      mockSettings.shouldLoadDeferredViewsOnAutoRefresh = false;
      const view = strictProxy<ViewOriginal>({
        getViewType: () => 'test',
        leaf: strictProxy<WorkspaceLeafOriginal>({ isDeferred: true })
      });
      expect(testable(component).canAutoRefreshView(view)).toBe(false);
    });

    it('should return true for a deferred leaf when loading deferred views on auto-refresh is enabled', () => {
      const component = createLoadedComponent();
      mockSettings.shouldLoadDeferredViewsOnAutoRefresh = true;
      const view = strictProxy<ViewOriginal>({
        getViewType: () => 'test',
        leaf: strictProxy<WorkspaceLeafOriginal>({ isDeferred: true })
      });
      expect(testable(component).canAutoRefreshView(view)).toBe(true);
    });

    it('should return false for a source-mode MarkdownView when source-mode auto-refresh is disabled', () => {
      const component = createLoadedComponent();
      mockSettings.shouldAutoRefreshMarkdownViewInSourceMode = false;
      const leaf = createLeafStub({});
      const view = createMarkdownView({ mode: 'source', viewType: 'markdown' }, leaf);
      expect(testable(component).canAutoRefreshView(view)).toBe(false);
    });

    it('should return true for a source-mode MarkdownView when source-mode auto-refresh is enabled', () => {
      const component = createLoadedComponent();
      mockSettings.shouldAutoRefreshMarkdownViewInSourceMode = true;
      const leaf = createLeafStub({});
      const view = createMarkdownView({ mode: 'source', viewType: 'markdown' }, leaf);
      expect(testable(component).canAutoRefreshView(view)).toBe(true);
    });

    it('should return true for a preview-mode MarkdownView regardless of the source-mode setting', () => {
      const component = createLoadedComponent();
      mockSettings.shouldAutoRefreshMarkdownViewInSourceMode = false;
      const leaf = createLeafStub({});
      const view = createMarkdownView({ mode: 'preview', viewType: 'markdown' }, leaf);
      expect(testable(component).canAutoRefreshView(view)).toBe(true);
    });

    it('should return false for a note whose frontmatter property is false', () => {
      const component = createLoadedComponent();
      stubFrontmatter({ 'auto-refresh': false });
      const view = createFileView({ file: castTo<TAbstractFile>({ path: 'heavy.md' }), viewType: 'test' }, createLeafStub({}));
      expect(testable(component).canAutoRefreshView(view)).toBe(false);
    });

    it('should return true for a note whose frontmatter property is true even when its view type is excluded', () => {
      const component = createLoadedComponent();
      mockSettings.excludeViewTypesForAutoRefresh = ['test'];
      stubFrontmatter({ 'auto-refresh': true });
      const view = createFileView({ file: castTo<TAbstractFile>({ path: 'live.md' }), viewType: 'test' }, createLeafStub({}));
      expect(testable(component).canAutoRefreshView(view)).toBe(true);
    });

    it('should fall back to the view type filters when the note has no override', () => {
      const component = createLoadedComponent();
      mockSettings.excludeViewTypesForAutoRefresh = ['test'];
      stubFrontmatter({ other: true });
      const view = createFileView({ file: castTo<TAbstractFile>({ path: 'plain.md' }), viewType: 'test' }, createLeafStub({}));
      expect(testable(component).canAutoRefreshView(view)).toBe(false);
    });

    it('should ignore the frontmatter property when its name setting is empty', () => {
      const component = createLoadedComponent();
      mockSettings.autoRefreshFrontmatterPropertyName = '';
      stubFrontmatter({ 'auto-refresh': false });
      const view = createFileView({ file: castTo<TAbstractFile>({ path: 'heavy.md' }), viewType: 'test' }, createLeafStub({}));
      expect(testable(component).canAutoRefreshView(view)).toBe(true);
    });

    it('should ignore the override for a FileView with no file', () => {
      const component = createLoadedComponent();
      const getFileCache = stubFrontmatter({ 'auto-refresh': false });
      const view = createFileView({ file: null, viewType: 'test' }, createLeafStub({}));
      expect(testable(component).canAutoRefreshView(view)).toBe(true);
      expect(getFileCache).not.toHaveBeenCalled();
    });
  });

  describe('loadDeferredViews', () => {
    it('should return early when loading deferred views on start is disabled', async () => {
      const component = createLoadedComponent();
      mockSettings.shouldLoadDeferredViewsOnStart = false;
      await testable(component).loadDeferredViews();
      expect(iterateAllLeaves).not.toHaveBeenCalled();
    });

    it('should load deferred views when loading deferred views on start is enabled', async () => {
      const component = createLoadedComponent();
      mockSettings.shouldLoadDeferredViewsOnStart = true;
      const loadIfDeferred = vi.fn(asyncNoop);
      const leaf = createLeafStub({ isDeferred: true, loadIfDeferred });
      iterateAllLeaves.mockImplementation((callback: (leaf: WorkspaceLeafOriginal) => void) => {
        callback(leaf);
      });

      vi.useFakeTimers();
      const promise = testable(component).loadDeferredViews();
      await vi.runAllTimersAsync();
      await promise;
      expect(loadIfDeferred).toHaveBeenCalled();
    });
  });

  describe('onLayoutReady', () => {
    it('should register the vault modify event and the saveSettings listener', async () => {
      const component = createLoadedComponent();
      getActiveViewOfType.mockReturnValue(null);

      await testable(component).onLayoutReady();

      expect(onVault).toHaveBeenCalledWith('modify', expect.any(Function));
      expect(capturedSaveSettingsCallback).toBeDefined();
    });

    it('should re-register the auto-refresh timer when settings are saved', async () => {
      const component = createLoadedComponent();
      getActiveViewOfType.mockReturnValue(null);
      await testable(component).onLayoutReady();

      mockSettings.autoRefreshMode = AutoRefreshMode.AllOpenViews;
      mockSettings.autoRefreshIntervalInSeconds = 1;
      vi.useFakeTimers();
      const setIntervalSpy = vi.spyOn(window, 'setInterval');
      await capturedSaveSettingsCallback?.();
      expect(setIntervalSpy).toHaveBeenCalled();
    });

    it('should install a working onOpenTabHeaderMenu patch on WorkspaceLeaf', async () => {
      const component = createLoadedComponent();
      getActiveViewOfType.mockReturnValue(null);
      const baseSpy = vi.spyOn(castTo<WorkspaceLeafOriginal>(WorkspaceLeaf.prototype), 'onOpenTabHeaderMenu');

      await testable(component).onLayoutReady();

      const leaf = realLeaf();
      leaf.view = castTo<ViewOriginal>({ getViewType: () => 'markdown' });
      const $event = new MouseEvent('click');
      const parentEl = activeWindow.createDiv();
      castTo<WorkspaceLeafOriginal>(leaf).onOpenTabHeaderMenu($event, parentEl);

      expect(baseSpy).toHaveBeenCalled();
    });
  });

  describe('registerAutoRefreshTimer', () => {
    it('should not set an interval in Off mode', () => {
      const component = createLoadedComponent();
      mockSettings.autoRefreshMode = AutoRefreshMode.Off;
      vi.useFakeTimers();
      const setIntervalSpy = vi.spyOn(window, 'setInterval');
      testable(component).registerAutoRefreshTimer();
      expect(setIntervalSpy).not.toHaveBeenCalled();
    });

    it('should set an interval when not in Off mode', () => {
      const component = createLoadedComponent();
      mockSettings.autoRefreshMode = AutoRefreshMode.AllOpenViews;
      mockSettings.autoRefreshIntervalInSeconds = 5;
      vi.useFakeTimers();
      const setIntervalSpy = vi.spyOn(window, 'setInterval');
      testable(component).registerAutoRefreshTimer();
      expect(setIntervalSpy).toHaveBeenCalled();
    });

    it('should clear the previous interval when called again', () => {
      const component = createLoadedComponent();
      mockSettings.autoRefreshMode = AutoRefreshMode.AllOpenViews;
      mockSettings.autoRefreshIntervalInSeconds = 5;
      vi.useFakeTimers();
      const clearIntervalSpy = vi.spyOn(window, 'clearInterval');
      testable(component).registerAutoRefreshTimer();
      testable(component).registerAutoRefreshTimer();
      expect(clearIntervalSpy).toHaveBeenCalled();
    });

    it('should refresh matching views when the interval fires', async () => {
      const component = createLoadedComponent();
      mockSettings.autoRefreshMode = AutoRefreshMode.AllOpenViews;
      mockSettings.autoRefreshIntervalInSeconds = 1;
      const rebuildView = vi.fn(asyncNoop);
      const leaf = createLeafStub({ rebuildView });
      leaf.view = createGenericView({ viewType: 'test' }, leaf);
      iterateAllLeaves.mockImplementation((callback: (leaf: WorkspaceLeafOriginal) => void) => {
        callback(leaf);
      });

      vi.useFakeTimers();
      testable(component).registerAutoRefreshTimer();
      await vi.advanceTimersByTimeAsync(1000);
      expect(rebuildView).toHaveBeenCalled();
    });
  });

  describe('auto refresh pause', () => {
    it('should start unpaused', () => {
      const component = createLoadedComponent();
      expect(component.isAutoRefreshPaused).toBe(false);
    });

    it('should report whether any auto refresh is configured', () => {
      const component = createLoadedComponent();
      expect(component.isAutoRefreshConfigured()).toBe(false);

      mockSettings.shouldAutoRefreshOnFileChange = true;
      expect(component.isAutoRefreshConfigured()).toBe(true);

      mockSettings.shouldAutoRefreshOnFileChange = false;
      mockSettings.shouldAutoRefreshOnDayChange = true;
      expect(component.isAutoRefreshConfigured()).toBe(true);

      mockSettings.shouldAutoRefreshOnDayChange = false;
      mockSettings.shouldAutoRefreshOnWindowFocus = true;
      expect(component.isAutoRefreshConfigured()).toBe(true);

      mockSettings.shouldAutoRefreshOnWindowFocus = false;
      mockSettings.autoRefreshMode = AutoRefreshMode.ActiveView;
      expect(component.isAutoRefreshConfigured()).toBe(true);
    });

    it('should pause, notify listeners and show a notice', async () => {
      const component = createLoadedComponent();
      const listener = vi.fn();
      component.onAutoRefreshPauseChange(listener);

      await component.toggleAutoRefreshPause();

      expect(component.isAutoRefreshPaused).toBe(true);
      expect(listener).toHaveBeenCalledTimes(1);
      expect(showNotice).toHaveBeenCalledWith('Auto refresh paused.');
      expect(iterateAllLeaves).not.toHaveBeenCalled();
    });

    it('should stop notifying a removed listener', async () => {
      const component = createLoadedComponent();
      const listener = vi.fn();
      const removeListener = component.onAutoRefreshPauseChange(listener);
      removeListener();

      await component.toggleAutoRefreshPause();
      expect(listener).not.toHaveBeenCalled();
    });

    it('should skip the timer refresh while paused', async () => {
      const component = createLoadedComponent();
      mockSettings.autoRefreshMode = AutoRefreshMode.AllOpenViews;
      mockSettings.autoRefreshIntervalInSeconds = 1;
      const rebuildView = vi.fn(asyncNoop);
      const leaf = createLeafStub({ rebuildView });
      leaf.view = createGenericView({ viewType: 'test' }, leaf);
      iterateAllLeaves.mockImplementation((callback: (leaf: WorkspaceLeafOriginal) => void) => {
        callback(leaf);
      });
      await component.toggleAutoRefreshPause();

      vi.useFakeTimers();
      testable(component).registerAutoRefreshTimer();
      await vi.advanceTimersByTimeAsync(3000);
      expect(rebuildView).not.toHaveBeenCalled();
    });

    it('should skip the file-change refresh while paused', async () => {
      const component = createLoadedComponent();
      mockSettings.shouldAutoRefreshOnFileChange = true;
      isFileMock.mockReturnValue(true);
      await component.toggleAutoRefreshPause();

      testable(component).handleModify(castTo<TAbstractFile>({ path: 'test.md' }));
      expect(iterateAllLeaves).not.toHaveBeenCalled();
    });

    it('should resume, show a notice and refresh the views the timer covers', async () => {
      const component = createLoadedComponent();
      mockSettings.autoRefreshMode = AutoRefreshMode.AllOpenViews;
      const rebuildView = vi.fn(asyncNoop);
      const leaf = createLeafStub({ rebuildView });
      leaf.view = createGenericView({ viewType: 'test' }, leaf);
      iterateAllLeaves.mockImplementation((callback: (leaf: WorkspaceLeafOriginal) => void) => {
        callback(leaf);
      });

      await component.toggleAutoRefreshPause();
      await component.toggleAutoRefreshPause();

      expect(component.isAutoRefreshPaused).toBe(false);
      expect(showNotice).toHaveBeenLastCalledWith('Auto refresh resumed.');
      expect(rebuildView).toHaveBeenCalledTimes(1);
    });

    it('should refresh on resume only the views of files changed while paused', async () => {
      const component = createLoadedComponent();
      mockSettings.shouldAutoRefreshOnFileChange = true;
      isFileMock.mockReturnValue(true);
      const changedFile = castTo<TAbstractFile>({ path: 'changed.md' });
      const changedRebuildView = vi.fn(asyncNoop);
      const changedLeaf = createLeafStub({ rebuildView: changedRebuildView });
      changedLeaf.view = createFileView({ file: changedFile, viewType: 'test' }, changedLeaf);
      const untouchedRebuildView = vi.fn(asyncNoop);
      const untouchedLeaf = createLeafStub({ rebuildView: untouchedRebuildView });
      untouchedLeaf.view = createFileView({ file: castTo<TAbstractFile>({ path: 'untouched.md' }), viewType: 'test' }, untouchedLeaf);
      const emptyRebuildView = vi.fn(asyncNoop);
      const emptyLeaf = createLeafStub({ rebuildView: emptyRebuildView });
      emptyLeaf.view = createFileView({ file: null, viewType: 'test' }, emptyLeaf);
      const genericRebuildView = vi.fn(asyncNoop);
      const genericLeaf = createLeafStub({ rebuildView: genericRebuildView });
      genericLeaf.view = createGenericView({ viewType: 'test' }, genericLeaf);

      await component.toggleAutoRefreshPause();
      testable(component).handleModify(changedFile);
      iterateAllLeaves.mockImplementation((callback: (leaf: WorkspaceLeafOriginal) => void) => {
        callback(changedLeaf);
        callback(untouchedLeaf);
        callback(emptyLeaf);
        callback(genericLeaf);
      });
      await component.toggleAutoRefreshPause();

      expect(changedRebuildView).toHaveBeenCalledTimes(1);
      expect(untouchedRebuildView).not.toHaveBeenCalled();
      expect(emptyRebuildView).not.toHaveBeenCalled();
      expect(genericRebuildView).not.toHaveBeenCalled();

      // The changed files are forgotten once caught up, so the next resume refreshes nothing.
      await component.toggleAutoRefreshPause();
      await component.toggleAutoRefreshPause();
      expect(changedRebuildView).toHaveBeenCalledTimes(1);
    });

    it('should not refresh on resume a changed file whose view cannot auto refresh', async () => {
      const component = createLoadedComponent();
      mockSettings.shouldAutoRefreshOnFileChange = true;
      mockSettings.excludeViewTypesForAutoRefresh = ['test'];
      isFileMock.mockReturnValue(true);
      const changedFile = castTo<TAbstractFile>({ path: 'changed.md' });
      const rebuildView = vi.fn(asyncNoop);
      const leaf = createLeafStub({ rebuildView });
      leaf.view = createFileView({ file: changedFile, viewType: 'test' }, leaf);

      await component.toggleAutoRefreshPause();
      testable(component).handleModify(changedFile);
      iterateAllLeaves.mockImplementation((callback: (leaf: WorkspaceLeafOriginal) => void) => {
        callback(leaf);
      });
      await component.toggleAutoRefreshPause();

      expect(rebuildView).not.toHaveBeenCalled();
    });

    it('should not refresh on resume changed files once file-change refresh is turned off', async () => {
      const component = createLoadedComponent();
      mockSettings.shouldAutoRefreshOnFileChange = true;
      isFileMock.mockReturnValue(true);
      const changedFile = castTo<TAbstractFile>({ path: 'changed.md' });
      const rebuildView = vi.fn(asyncNoop);
      const leaf = createLeafStub({ rebuildView });
      leaf.view = createFileView({ file: changedFile, viewType: 'test' }, leaf);

      await component.toggleAutoRefreshPause();
      testable(component).handleModify(changedFile);
      mockSettings.shouldAutoRefreshOnFileChange = false;
      iterateAllLeaves.mockImplementation((callback: (leaf: WorkspaceLeafOriginal) => void) => {
        callback(leaf);
      });
      await component.toggleAutoRefreshPause();

      expect(rebuildView).not.toHaveBeenCalled();
    });
  });

  describe('auto refresh events', () => {
    interface OpenViews {
      readonly hiddenRebuildView: ReturnType<typeof vi.fn>;
      readonly visibleRebuildView: ReturnType<typeof vi.fn>;
    }

    function openViews(): OpenViews {
      const hiddenRebuildView = vi.fn(asyncNoop);
      const hiddenLeaf = createLeafStub({ isVisible: false, rebuildView: hiddenRebuildView });
      hiddenLeaf.view = createGenericView({ viewType: 'hidden' }, hiddenLeaf);
      const visibleRebuildView = vi.fn(asyncNoop);
      const visibleLeaf = createLeafStub({ isVisible: true, rebuildView: visibleRebuildView });
      visibleLeaf.view = createGenericView({ viewType: 'visible' }, visibleLeaf);
      iterateAllLeaves.mockImplementation((callback: (leaf: WorkspaceLeafOriginal) => void) => {
        callback(hiddenLeaf);
        callback(visibleLeaf);
      });
      return { hiddenRebuildView, visibleRebuildView };
    }

    it('should do nothing when the settings are off', async () => {
      const component = createLoadedComponent();
      const { hiddenRebuildView, visibleRebuildView } = openViews();

      testable(component).handleAutoRefreshEvents([AutoRefreshEvent.DayChange, AutoRefreshEvent.WindowFocus]);
      await waitForAllAsyncOperations();

      expect(hiddenRebuildView).not.toHaveBeenCalled();
      expect(visibleRebuildView).not.toHaveBeenCalled();
    });

    it('should refresh every open view on a day change with the timer off', async () => {
      const component = createLoadedComponent();
      mockSettings.shouldAutoRefreshOnDayChange = true;
      const { hiddenRebuildView, visibleRebuildView } = openViews();

      testable(component).handleAutoRefreshEvents([AutoRefreshEvent.DayChange]);
      await waitForAllAsyncOperations();

      expect(hiddenRebuildView).toHaveBeenCalledTimes(1);
      expect(visibleRebuildView).toHaveBeenCalledTimes(1);
    });

    it('should refresh only visible views on a window focus with the timer off', async () => {
      const component = createLoadedComponent();
      mockSettings.shouldAutoRefreshOnWindowFocus = true;
      const { hiddenRebuildView, visibleRebuildView } = openViews();

      testable(component).handleAutoRefreshEvents([AutoRefreshEvent.WindowFocus]);
      await waitForAllAsyncOperations();

      expect(hiddenRebuildView).not.toHaveBeenCalled();
      expect(visibleRebuildView).toHaveBeenCalledTimes(1);
    });

    it('should refresh each view once when both events happen together', async () => {
      const component = createLoadedComponent();
      mockSettings.shouldAutoRefreshOnDayChange = true;
      mockSettings.shouldAutoRefreshOnWindowFocus = true;
      const { hiddenRebuildView, visibleRebuildView } = openViews();

      testable(component).handleAutoRefreshEvents([AutoRefreshEvent.DayChange, AutoRefreshEvent.WindowFocus]);
      await waitForAllAsyncOperations();

      expect(hiddenRebuildView).toHaveBeenCalledTimes(1);
      expect(visibleRebuildView).toHaveBeenCalledTimes(1);
    });

    it('should follow the auto refresh mode when one is set', async () => {
      const component = createLoadedComponent();
      mockSettings.autoRefreshMode = AutoRefreshMode.AllVisibleViews;
      mockSettings.shouldAutoRefreshOnDayChange = true;
      const { hiddenRebuildView, visibleRebuildView } = openViews();

      testable(component).handleAutoRefreshEvents([AutoRefreshEvent.DayChange]);
      await waitForAllAsyncOperations();

      expect(hiddenRebuildView).not.toHaveBeenCalled();
      expect(visibleRebuildView).toHaveBeenCalledTimes(1);
    });

    it('should respect the excluded view types', async () => {
      const component = createLoadedComponent();
      mockSettings.excludeViewTypesForAutoRefresh = ['visible'];
      mockSettings.shouldAutoRefreshOnDayChange = true;
      const { hiddenRebuildView, visibleRebuildView } = openViews();

      testable(component).handleAutoRefreshEvents([AutoRefreshEvent.DayChange]);
      await waitForAllAsyncOperations();

      expect(hiddenRebuildView).toHaveBeenCalledTimes(1);
      expect(visibleRebuildView).not.toHaveBeenCalled();
    });

    it('should hold an event back while paused and catch up once on resume', async () => {
      const component = createLoadedComponent();
      mockSettings.shouldAutoRefreshOnDayChange = true;
      const { hiddenRebuildView } = openViews();

      await component.toggleAutoRefreshPause();
      testable(component).handleAutoRefreshEvents([AutoRefreshEvent.DayChange]);
      await waitForAllAsyncOperations();
      expect(hiddenRebuildView).not.toHaveBeenCalled();

      await component.toggleAutoRefreshPause();
      expect(hiddenRebuildView).toHaveBeenCalledTimes(1);

      await component.toggleAutoRefreshPause();
      await component.toggleAutoRefreshPause();
      expect(hiddenRebuildView).toHaveBeenCalledTimes(1);
    });

    it('should not catch up on resume once the setting is turned off', async () => {
      const component = createLoadedComponent();
      mockSettings.shouldAutoRefreshOnDayChange = true;
      const { hiddenRebuildView } = openViews();

      await component.toggleAutoRefreshPause();
      testable(component).handleAutoRefreshEvents([AutoRefreshEvent.DayChange]);
      mockSettings.shouldAutoRefreshOnDayChange = false;
      await component.toggleAutoRefreshPause();

      expect(hiddenRebuildView).not.toHaveBeenCalled();
    });
  });

  describe('executeKeepingFocus', () => {
    it('should run the callback and restore focus to the active element', async () => {
      const component = createLoadedComponent();
      const button = activeWindow.createEl('button');
      activeDocument.body.append(button);
      button.focus();
      const focusSpy = vi.spyOn(button, 'focus');
      const callback = vi.fn(asyncNoop);

      await testable(component).executeKeepingFocus(callback);

      expect(callback).toHaveBeenCalled();
      expect(focusSpy).toHaveBeenCalled();
      button.remove();
    });

    it('should restore focus even when the callback throws', async () => {
      const component = createLoadedComponent();
      const button = activeWindow.createEl('button');
      activeDocument.body.append(button);
      button.focus();
      const focusSpy = vi.spyOn(button, 'focus');
      const callback = vi.fn((): Promise<void> => Promise.reject(new Error('boom')));

      await expect(testable(component).executeKeepingFocus(callback)).rejects.toThrow('boom');
      expect(focusSpy).toHaveBeenCalled();
      button.remove();
    });

    it('should run the callback when there is no active element', async () => {
      const component = createLoadedComponent();
      vi.spyOn(activeDocument, 'activeElement', 'get').mockReturnValue(null);
      const callback = vi.fn(asyncNoop);

      await testable(component).executeKeepingFocus(callback);
      expect(callback).toHaveBeenCalled();
    });
  });
});

// --- Helpers ---

interface CodeMirrorStub {
  readonly dispatch: () => void;
  readonly scrollDOM: ScrollDomStub;
  readonly state: EditorStateStub;
}

interface DocStub {
  readonly length: number;
}

interface EditorStateStub {
  readonly doc: DocStub;
  readonly selection: object;
}

interface FileViewAugment {
  // eslint-disable-next-line typescript-dev-toolkit/readonly-interface-members -- The fixture assigns this member after constructing the mock view.
  containerEl: HTMLElement;
  // eslint-disable-next-line typescript-dev-toolkit/readonly-interface-members -- The fixture assigns this member after constructing the mock view.
  file: unknown;
  // eslint-disable-next-line typescript-dev-toolkit/readonly-interface-members -- The fixture assigns this member after constructing the mock view.
  getViewType: () => string;
  // eslint-disable-next-line typescript-dev-toolkit/readonly-interface-members -- The fixture assigns this member after constructing the mock view.
  leaf: WorkspaceLeafOriginal;
}

interface FileViewSpec {
  readonly file: unknown;
  readonly viewType: string;
}

interface GenericViewSpec extends ViewStubMembers {
  readonly viewType?: string;
}

interface ItemViewAugment {
  // eslint-disable-next-line typescript-dev-toolkit/readonly-interface-members -- The fixture assigns this member after constructing the mock view.
  addAction: AddActionFunction;
  // eslint-disable-next-line typescript-dev-toolkit/readonly-interface-members -- The fixture assigns this member after constructing the mock view.
  containerEl: HTMLElement;
  // eslint-disable-next-line typescript-dev-toolkit/readonly-interface-members -- The fixture assigns this member after constructing the mock view.
  getViewType: () => string;
  // eslint-disable-next-line typescript-dev-toolkit/readonly-interface-members -- The fixture assigns this member after constructing the mock view.
  leaf: WorkspaceLeafOriginal;
}

interface ItemViewSpec {
  readonly addAction: AddActionFunction;
  readonly leaf?: WorkspaceLeafOriginal;
}

interface MarkdownEditModeStub {
  // eslint-disable-next-line typescript-dev-toolkit/readonly-interface-members -- The fixture assigns this member after constructing the mock view.
  editor: MarkdownEditorStub;
}

interface MarkdownEditorStub {
  readonly cm: CodeMirrorStub;
}

interface MarkdownViewAugment {
  // eslint-disable-next-line typescript-dev-toolkit/readonly-interface-members -- The fixture assigns this member after constructing the mock view.
  containerEl: HTMLElement;
  // eslint-disable-next-line typescript-dev-toolkit/readonly-interface-members -- The fixture assigns this member after constructing the mock view.
  currentMode: unknown;
  // eslint-disable-next-line typescript-dev-toolkit/readonly-interface-members -- The fixture assigns this member after constructing the mock view.
  dirty: boolean;
  readonly editMode: MarkdownEditModeStub;
  // eslint-disable-next-line typescript-dev-toolkit/readonly-interface-members -- The fixture assigns this member after constructing the mock view.
  file: unknown;
  // eslint-disable-next-line typescript-dev-toolkit/readonly-interface-members -- The fixture assigns this member after constructing the mock view.
  leaf: WorkspaceLeafOriginal;
  readonly modes: Record<MarkdownViewMode, unknown>;
  // eslint-disable-next-line typescript-dev-toolkit/readonly-interface-members -- The fixture assigns this member after constructing the mock view.
  previewMode: PreviewModeStub;
}

type MarkdownViewMode = 'preview' | 'source';

interface MarkdownViewSpec {
  readonly dispatch?: () => void;
  readonly file?: unknown;
  readonly mode: MarkdownViewMode;
  readonly rerender?: () => void;
  readonly viewType?: string;
}

interface PreviewModeStub {
  readonly rerender: () => void;
}

interface ScrollDomStub {
  readonly scrollTop: number;
}

interface TextFileViewAugment {
  // eslint-disable-next-line typescript-dev-toolkit/readonly-interface-members -- The fixture assigns this member after constructing the mock view.
  containerEl: HTMLElement;
  // eslint-disable-next-line typescript-dev-toolkit/readonly-interface-members -- The fixture assigns this member after constructing the mock view.
  dirty: boolean;
  // eslint-disable-next-line typescript-dev-toolkit/readonly-interface-members -- The fixture assigns this member after constructing the mock view.
  leaf: WorkspaceLeafOriginal;
  // eslint-disable-next-line typescript-dev-toolkit/readonly-interface-members -- The fixture assigns this member after constructing the mock view.
  save: () => Promise<void>;
}

interface TextFileViewSpec {
  readonly dirty: boolean;
  readonly save: () => Promise<void>;
}

function asyncNoop(): Promise<void> {
  return noopAsync();
}

function createFileView(spec: FileViewSpec, leaf: WorkspaceLeafOriginal): ViewOriginal {
  const view = new FileViewClass(realLeaf());
  const augmented = castTo<FileViewAugment>(view);
  augmented.file = spec.file;
  augmented.getViewType = (): string => spec.viewType;
  augmented.containerEl = createScrollEl();
  augmented.leaf = leaf;
  return castTo<ViewOriginal>(view);
}

function createGenericView(members: GenericViewSpec, leaf: WorkspaceLeafOriginal): ViewOriginal {
  return strictProxy<ViewOriginal>({
    containerEl: members.containerEl ?? createScrollEl(),
    getViewType: members.getViewType ?? ((): string => members.viewType ?? 'generic'),
    leaf
  });
}

function createItemView(spec: ItemViewSpec): ViewOriginal {
  const leaf = spec.leaf ?? createLeafStub({});
  const view = new ItemViewClass(realLeaf());
  const augmented = castTo<ItemViewAugment>(view);
  augmented.addAction = spec.addAction;
  augmented.containerEl = createScrollEl();
  augmented.getViewType = (): string => 'item';
  augmented.leaf = leaf;
  return castTo<ViewOriginal>(view);
}

function createLeafStub(spec: LeafStubSpec): WorkspaceLeafOriginal {
  return strictProxy<WorkspaceLeafOriginal>({
    isDeferred: spec.isDeferred ?? false,
    isVisible: (): boolean => spec.isVisible ?? false,
    loadIfDeferred: spec.loadIfDeferred ?? asyncNoop,
    rebuildView: spec.rebuildView ?? asyncNoop,
    view: spec.view ?? castTo<ViewOriginal>({})
  });
}

function createLoadedComponent(): RefreshAnyViewComponent {
  const component = new RefreshAnyViewComponent({
    app,
    pluginNoticeComponent: strictProxy<PluginNoticeComponent>({ showNotice }),
    pluginSettingsComponent,
    viewTypeDisplay: strictProxy<ViewTypeDisplay>({})
  });
  component.load();
  loadedComponent = component;
  return component;
}

function createMarkdownView(spec: MarkdownViewSpec, leaf: WorkspaceLeafOriginal): ViewOriginal {
  const view = new MarkdownViewClass(realLeaf());
  const augmented = castTo<MarkdownViewAugment>(view);
  augmented.dirty = false;
  // `getMode()` reads `currentMode.type`, as in Obsidian, so switch the mode the view is in rather than a flag.
  augmented.currentMode = augmented.modes[spec.mode];
  augmented.file = spec.file ?? null;
  augmented.containerEl = createScrollEl();
  augmented.leaf = leaf;
  augmented.previewMode = { rerender: spec.rerender ?? vi.fn() };
  // `MarkdownView.editor` is a getter over `editMode.editor`, as in Obsidian, so the stub goes where it reads.
  augmented.editMode.editor = {
    cm: {
      dispatch: spec.dispatch ?? vi.fn(),
      scrollDOM: { scrollTop: 0 },
      state: { doc: { length: 10 }, selection: {} }
    }
  };
  return castTo<ViewOriginal>(view);
}

function createScrollEl(): HTMLElement {
  return castTo<HTMLElement>({ scrollLeft: 0, scrollTop: 0 });
}

function createTextFileView(spec: TextFileViewSpec, leaf: WorkspaceLeafOriginal): ViewOriginal {
  const view = new TextFileViewClass(realLeaf());
  const augmented = castTo<TextFileViewAugment>(view);
  augmented.dirty = spec.dirty;
  augmented.save = spec.save;
  augmented.containerEl = createScrollEl();
  augmented.leaf = leaf;
  return castTo<ViewOriginal>(view);
}

function realLeaf(): WorkspaceLeaf {
  return WorkspaceLeaf.create2__(appMock);
}

function resetSettings(): void {
  const defaults = new PluginSettings();
  mockSettings.autoRefreshFrontmatterPropertyName = defaults.autoRefreshFrontmatterPropertyName;
  mockSettings.autoRefreshIntervalInSeconds = defaults.autoRefreshIntervalInSeconds;
  mockSettings.autoRefreshMode = defaults.autoRefreshMode;
  mockSettings.excludeViewTypesForAutoRefresh = [];
  mockSettings.includeViewTypesForAutoRefresh = [];
  mockSettings.shouldAutoRefreshMarkdownViewInSourceMode = defaults.shouldAutoRefreshMarkdownViewInSourceMode;
  mockSettings.shouldAutoRefreshOnDayChange = defaults.shouldAutoRefreshOnDayChange;
  mockSettings.shouldAutoRefreshOnFileChange = defaults.shouldAutoRefreshOnFileChange;
  mockSettings.shouldAutoRefreshOnWindowFocus = defaults.shouldAutoRefreshOnWindowFocus;
  mockSettings.shouldLoadDeferredViewsOnAutoRefresh = defaults.shouldLoadDeferredViewsOnAutoRefresh;
  mockSettings.shouldLoadDeferredViewsOnStart = defaults.shouldLoadDeferredViewsOnStart;
  mockSettings.shouldUseQuickMarkdownViewRefresh = defaults.shouldUseQuickMarkdownViewRefresh;
}

function stubFrontmatter(frontmatter: Record<string, unknown>): ReturnType<typeof vi.fn> {
  const getFileCache = vi.fn(() => ({ frontmatter }));
  appMock.metadataCache.getFileCache = castTo<typeof appMock.metadataCache.getFileCache>(getFileCache);
  return getFileCache;
}

function testable(component: RefreshAnyViewComponent): Testable {
  return castTo<Testable>(component);
}
