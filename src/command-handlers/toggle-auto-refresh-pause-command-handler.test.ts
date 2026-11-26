import { noopAsync } from '@mnaoumov/typescript-lib/function';
import { waitForAllAsyncOperations } from '@mnaoumov/typescript-test-toolkit/async-operation-tracking';
import { strictProxy } from '@mnaoumov/typescript-test-toolkit/strict-proxy';
import {
  describe,
  expect,
  it,
  vi
} from 'vitest';

import type { RefreshAnyViewComponent } from '../refresh-any-view-component.ts';

import { ToggleAutoRefreshPauseCommandHandler } from './toggle-auto-refresh-pause-command-handler.ts';

interface ComponentSpec {
  readonly isAutoRefreshConfigured: boolean;
  readonly isAutoRefreshPaused: boolean;
}

describe('ToggleAutoRefreshPauseCommandHandler', () => {
  it('should build a command with the expected id, name and icon', () => {
    const command = createHandler({ isAutoRefreshConfigured: true, isAutoRefreshPaused: false }).buildCommand();
    expect(command.id).toBe('toggle-auto-refresh-pause');
    expect(command.name).toBe('Pause or resume auto refresh');
    expect(command.icon).toBe('pause');
  });

  it('should be unavailable while nothing is configured and nothing is paused', () => {
    const command = createHandler({ isAutoRefreshConfigured: false, isAutoRefreshPaused: false }).buildCommand();
    expect(command.checkCallback?.(true)).toBe(false);
  });

  it('should be available while auto refresh is configured', () => {
    const command = createHandler({ isAutoRefreshConfigured: true, isAutoRefreshPaused: false }).buildCommand();
    expect(command.checkCallback?.(true)).toBe(true);
  });

  it('should be available while paused, so a pause can always be resumed', () => {
    const command = createHandler({ isAutoRefreshConfigured: false, isAutoRefreshPaused: true }).buildCommand();
    expect(command.checkCallback?.(true)).toBe(true);
  });

  it('should toggle the pause when executed', async () => {
    const toggleAutoRefreshPause = vi.fn((): Promise<void> => noopAsync());
    const handler = new ToggleAutoRefreshPauseCommandHandler({
      refreshAnyViewComponent: strictProxy<RefreshAnyViewComponent>({
        isAutoRefreshConfigured: () => true,
        isAutoRefreshPaused: false,
        toggleAutoRefreshPause
      })
    });
    expect(handler.buildCommand().checkCallback?.(false)).toBe(true);
    await waitForAllAsyncOperations();
    expect(toggleAutoRefreshPause).toHaveBeenCalled();
  });
});

function createHandler(spec: ComponentSpec): ToggleAutoRefreshPauseCommandHandler {
  return new ToggleAutoRefreshPauseCommandHandler({
    refreshAnyViewComponent: strictProxy<RefreshAnyViewComponent>({
      isAutoRefreshConfigured: () => spec.isAutoRefreshConfigured,
      isAutoRefreshPaused: spec.isAutoRefreshPaused,
      toggleAutoRefreshPause: (): Promise<void> => noopAsync()
    })
  });
}
