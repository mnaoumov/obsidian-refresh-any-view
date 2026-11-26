import type { App as AppOriginal } from 'obsidian';

import { noopAsync } from '@mnaoumov/typescript-lib/function';
import { castTo } from '@mnaoumov/typescript-lib/object-utils';
import { waitForAllAsyncOperations } from '@mnaoumov/typescript-test-toolkit/async-operation-tracking';
import { App } from 'obsidian-test-mocks/obsidian';
import {
  describe,
  expect,
  it,
  vi
} from 'vitest';

import { ViewTypeModal } from './view-type-modal.ts';

interface ModalSetup {
  readonly copyViewType: ReturnType<typeof vi.fn>;
  readonly modal: ViewTypeModal;
  readonly promiseResolve: ReturnType<typeof vi.fn>;
}

describe('ViewTypeModal', () => {
  it('should show the view type in a read-only text box under a View type title', () => {
    const { modal } = openModal();
    expect(modal.titleEl.textContent).toBe('View type');
    const input = modal.contentEl.querySelector('input');
    expect(input?.value).toBe('map');
    expect(input?.readOnly).toBe(true);
  });

  it('should select the text when the text box is focused', () => {
    const { modal } = openModal();
    const input = modal.contentEl.querySelector('input');
    const select = vi.spyOn(castTo<HTMLInputElement>(input), 'select');
    input?.dispatchEvent(new FocusEvent('focus'));
    expect(select).toHaveBeenCalled();
  });

  it('should copy the view type from the copy button', async () => {
    const { copyViewType, modal } = openModal();
    const copyButton = modal.contentEl.querySelector<HTMLElement>('.clickable-icon');
    expect(copyButton?.getAttribute('aria-label')).toBe('Copy');
    copyButton?.click();
    await waitForAllAsyncOperations();
    expect(copyViewType).toHaveBeenCalledWith('map');
  });

  it('should close and resolve from the Close button', () => {
    const { modal, promiseResolve } = openModal();
    const closeButton = modal.contentEl.querySelector<HTMLButtonElement>(':scope .modal-button-container button');
    expect(closeButton?.textContent).toBe('Close');
    closeButton?.click();
    expect(promiseResolve).toHaveBeenCalled();
  });
});

function openModal(): ModalSetup {
  const copyViewType = vi.fn((_viewType: string): Promise<void> => noopAsync());
  const promiseResolve = vi.fn();
  const modal = new ViewTypeModal({
    app: castTo<AppOriginal>(App.createConfigured__()),
    copyViewType,
    promiseResolve,
    viewType: 'map'
  });
  modal.open();
  return { copyViewType, modal, promiseResolve };
}
