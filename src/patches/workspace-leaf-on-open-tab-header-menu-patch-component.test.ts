import type {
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
  Menu,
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

import type { RefreshAnyViewComponent } from '../refresh-any-view-component.ts';
import type { ViewTypeDisplay } from '../view-type-display.ts';

import { WorkspaceLeafOnOpenTabHeaderMenuPatchComponent } from './workspace-leaf-on-open-tab-header-menu-patch-component.ts';

interface MenuItemTestable {
  readonly onClick__?: ($event: unknown) => void;
  readonly title__?: DocumentFragment | string;
}

interface MenuTestable {
  // `menuItems__`, not `items`: since obsidian-test-mocks 3.11.0 the latter also holds separators, and
  // every read here is of a member only a MenuItem has.
  readonly menuItems__: MenuItemTestable[];
}

interface RefreshAnyViewComponentStubSpec {
  readonly refreshView?: (view: ViewOriginal) => Promise<void>;
  readonly showViewType?: (viewType: string) => Promise<void>;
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

let appMock: App;
let loadedComponent: undefined | WorkspaceLeafOnOpenTabHeaderMenuPatchComponent;

describe('WorkspaceLeafOnOpenTabHeaderMenuPatchComponent', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    appMock = App.createConfigured__();
    castTo<WorkspaceLeafPrototypeTestable>(WorkspaceLeaf.prototype).onOpenTabHeaderMenu = noop;
  });

  afterEach(() => {
    // Unload the component so the real monkey-around patch on `WorkspaceLeaf.prototype` is removed,
    // preventing cross-test prototype-patch leakage.
    loadedComponent?.unload();
    loadedComponent = undefined;
    delete castTo<WorkspaceLeafPrototypeTestable>(WorkspaceLeaf.prototype).onOpenTabHeaderMenu;
    vi.restoreAllMocks();
  });

  it('should chain to the original method and add two menu items', () => {
    const baseSpy = vi.spyOn(castTo<WorkspaceLeafOriginal>(WorkspaceLeaf.prototype), 'onOpenTabHeaderMenu');
    loadPatchComponent({});
    const forEventSpy = vi.spyOn(Menu, 'forEvent');

    openTabHeaderMenu({ getViewType: () => 'markdown' });

    expect(baseSpy).toHaveBeenCalled();
    const menu = castTo<MenuTestable>(forEventSpy.mock.results[0]?.value);
    expect(menu.menuItems__).toHaveLength(2);
  });

  it('should refresh the leaf view when the first menu item is clicked', async () => {
    const refreshView = vi.fn((_view: ViewOriginal): Promise<void> => noopAsync());
    loadPatchComponent({ refreshView });
    const forEventSpy = vi.spyOn(Menu, 'forEvent');

    const view = castTo<ViewOriginal>({ getViewType: () => 'markdown' });
    const leaf = openTabHeaderMenu(view);

    const menu = castTo<MenuTestable>(forEventSpy.mock.results[0]?.value);
    menu.menuItems__[0]?.onClick__?.(new MouseEvent('click'));
    await waitForAllAsyncOperations();
    expect(refreshView).toHaveBeenCalledWith(castTo<WorkspaceLeafOriginal>(leaf).view);
  });

  it('should show the view type when the second menu item is clicked', async () => {
    const showViewType = vi.fn((_viewType: string): Promise<void> => noopAsync());
    loadPatchComponent({ showViewType });
    const forEventSpy = vi.spyOn(Menu, 'forEvent');

    openTabHeaderMenu({ getViewType: () => 'some-view-type' });

    const menu = castTo<MenuTestable>(forEventSpy.mock.results[0]?.value);
    expect(menu.menuItems__[1]?.title__).toBe('Show view type');
    menu.menuItems__[1]?.onClick__?.(new MouseEvent('click'));
    await waitForAllAsyncOperations();
    expect(showViewType).toHaveBeenCalledWith('some-view-type');
  });
});

function loadPatchComponent(spec: RefreshAnyViewComponentStubSpec): WorkspaceLeafOnOpenTabHeaderMenuPatchComponent {
  const refreshAnyViewComponent = strictProxy<RefreshAnyViewComponent>({
    refreshView: spec.refreshView ?? ((): Promise<void> => noopAsync())
  });
  const viewTypeDisplay = strictProxy<ViewTypeDisplay>({
    showViewType: spec.showViewType ?? ((): Promise<void> => noopAsync())
  });
  const component = new WorkspaceLeafOnOpenTabHeaderMenuPatchComponent(refreshAnyViewComponent, viewTypeDisplay);
  component.load();
  loadedComponent = component;
  return component;
}

function openTabHeaderMenu(view: Partial<ViewOriginal>): WorkspaceLeaf {
  const leaf = WorkspaceLeaf.create2__(appMock);
  leaf.view = castTo<typeof leaf.view>(view);
  const $event = new MouseEvent('click');
  const parentEl = activeWindow.createDiv();
  castTo<WorkspaceLeafOriginal>(leaf).onOpenTabHeaderMenu($event, parentEl);
  return leaf;
}
