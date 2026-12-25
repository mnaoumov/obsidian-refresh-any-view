import type { PluginNoticeComponent } from '@mnaoumov/obsidian-lib/components/plugin-notice-component';
import type { App as AppOriginal } from 'obsidian';

import {
  noop,
  noopAsync
} from '@mnaoumov/typescript-lib/function';
import { castTo } from '@mnaoumov/typescript-lib/object-utils';
import { waitForAllAsyncOperations } from '@mnaoumov/typescript-test-toolkit/async-operation-tracking';
import { strictProxy } from '@mnaoumov/typescript-test-toolkit/strict-proxy';
import { App } from 'obsidian-test-mocks/obsidian';
import {
  afterEach,
  describe,
  expect,
  it,
  vi
} from 'vitest';

import { ViewTypeModal } from './modals/view-type-modal.ts';
import { ViewTypeDisplay } from './view-type-display.ts';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('ViewTypeDisplay', () => {
  describe('copyViewType', () => {
    it('should write the view type to the clipboard and show a notice naming it', async () => {
      const writeText = mockClipboard((): Promise<void> => noopAsync());
      const showNotice = vi.fn();
      const display = createDisplay(showNotice);

      await display.copyViewType('map');
      expect(writeText).toHaveBeenCalledWith('map');
      const message = castTo<DocumentFragment>(showNotice.mock.calls[0]?.[0]);
      expect(message.textContent).toBe('Copied view type map to the clipboard.');
      expect(message.querySelector('code')?.textContent).toBe('map');
    });

    it('should show a failure notice when the clipboard refuses the write', async () => {
      mockClipboard((): Promise<void> => Promise.reject(new Error('denied')));
      vi.spyOn(console, 'error').mockImplementation(noop);
      const showNotice = vi.fn();
      const display = createDisplay(showNotice);

      await display.copyViewType('map');
      expect(showNotice).toHaveBeenCalledWith('Could not copy the view type to the clipboard. Select it and copy it by hand.');
    });
  });

  describe('copyViewTypeOrShowIt', () => {
    it('should only copy when the clipboard accepts the write', async () => {
      const writeText = mockClipboard((): Promise<void> => noopAsync());
      const display = createDisplay(vi.fn());
      const showViewType = vi.spyOn(display, 'showViewType');

      await display.copyViewTypeOrShowIt('map');
      expect(writeText).toHaveBeenCalledWith('map');
      expect(showViewType).not.toHaveBeenCalled();
    });

    it('should show the view type when the clipboard refuses the write', async () => {
      mockClipboard((): Promise<void> => Promise.reject(new Error('denied')));
      vi.spyOn(console, 'error').mockImplementation(noop);
      const display = createDisplay(vi.fn());
      const showViewType = vi.spyOn(display, 'showViewType').mockImplementation(noopAsync);

      await display.copyViewTypeOrShowIt('map');
      expect(showViewType).toHaveBeenCalledWith('map');
    });
  });

  describe('showViewType', () => {
    it('should open the view type modal and resolve when it closes', async () => {
      const writeText = mockClipboard((): Promise<void> => noopAsync());
      const onOpenSpy = vi.spyOn(ViewTypeModal.prototype, 'onOpen');
      const display = createDisplay(vi.fn());
      const promise = display.showViewType('map');

      const modal = castTo<ViewTypeModal>(onOpenSpy.mock.contexts[0]);
      expect(modal.contentEl.querySelector(':scope .copyable-value-text')?.textContent).toBe('map');
      modal.contentEl.querySelector<HTMLElement>('.clickable-icon')?.click();
      await waitForAllAsyncOperations();
      expect(writeText).toHaveBeenCalledWith('map');
      modal.close();
      await expect(promise).resolves.toBeUndefined();
    });
  });
});

function createDisplay(showNotice: PluginNoticeComponent['showNotice']): ViewTypeDisplay {
  return new ViewTypeDisplay({
    app: castTo<AppOriginal>(App.createConfigured__()),
    pluginNoticeComponent: strictProxy<PluginNoticeComponent>({ showNotice })
  });
}

function mockClipboard(writeTextImpl: (text: string) => Promise<void>): ReturnType<typeof vi.fn> {
  const writeText = vi.fn(writeTextImpl);
  Object.defineProperty(activeWindow.navigator, 'clipboard', {
    configurable: true,
    value: castTo<Clipboard>({ writeText })
  });
  return writeText;
}
