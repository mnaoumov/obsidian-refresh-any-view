import type { View } from 'obsidian';

import { noopAsync } from '@mnaoumov/typescript-lib/function';
import { castTo } from '@mnaoumov/typescript-lib/object-utils';
import { waitForAllAsyncOperations } from '@mnaoumov/typescript-test-toolkit/async-operation-tracking';
import { strictProxy } from '@mnaoumov/typescript-test-toolkit/strict-proxy';
import {
  describe,
  expect,
  it,
  vi
} from 'vitest';

import type { RefreshAnyViewComponent } from '../refresh-any-view-component.ts';
import type { ViewTypeDisplay } from '../view-type-display.ts';

import { CopyActiveViewTypeCommandHandler } from './copy-active-view-type-command-handler.ts';

interface ExecutableHandler {
  readonly execute: () => Promise<void>;
}

interface HandlerSpec {
  readonly copyViewTypeOrShowIt?: (viewType: string) => Promise<void>;
  readonly getActiveView?: () => null | View;
}

const MAP_VIEW = strictProxy<View>({ getViewType: (): string => 'map' });

describe('CopyActiveViewTypeCommandHandler', () => {
  it('should build a command with the expected id, name and icon', () => {
    const command = createHandler({}).buildCommand();
    expect(command.id).toBe('copy-active-view-type');
    expect(command.name).toBe('Copy active view type');
    expect(command.icon).toBe('copy');
  });

  it('should report unavailable when there is no active view', () => {
    expect(createHandler({}).buildCommand().checkCallback?.(true)).toBe(false);
  });

  it('should report available when there is an active view', () => {
    const handler = createHandler({ getActiveView: (): View => MAP_VIEW });
    expect(handler.buildCommand().checkCallback?.(true)).toBe(true);
  });

  it('should copy the active view type', async () => {
    const copyViewTypeOrShowIt = vi.fn((_viewType: string): Promise<void> => noopAsync());
    const handler = createHandler({ copyViewTypeOrShowIt, getActiveView: (): View => MAP_VIEW });
    handler.buildCommand().checkCallback?.(false);
    await waitForAllAsyncOperations();
    expect(copyViewTypeOrShowIt).toHaveBeenCalledWith('map');
  });

  it('should be a no-op when the active view disappears before execute runs', async () => {
    const copyViewTypeOrShowIt = vi.fn((_viewType: string): Promise<void> => noopAsync());
    const handler = createHandler({ copyViewTypeOrShowIt });
    await castTo<ExecutableHandler>(handler).execute();
    expect(copyViewTypeOrShowIt).not.toHaveBeenCalled();
  });
});

function createHandler(spec: HandlerSpec): CopyActiveViewTypeCommandHandler {
  return new CopyActiveViewTypeCommandHandler({
    refreshAnyViewComponent: strictProxy<RefreshAnyViewComponent>({
      getActiveView: spec.getActiveView ?? ((): null => null)
    }),
    viewTypeDisplay: strictProxy<ViewTypeDisplay>({
      copyViewTypeOrShowIt: spec.copyViewTypeOrShowIt ?? ((): Promise<void> => noopAsync())
    })
  });
}
