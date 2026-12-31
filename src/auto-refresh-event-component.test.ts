import type { App as AppOriginal } from 'obsidian';

import { castTo } from '@mnaoumov/typescript-lib/object-utils';
import { App } from 'obsidian-test-mocks/obsidian';
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi
} from 'vitest';

import {
  AutoRefreshEvent,
  AutoRefreshEventComponent
} from './auto-refresh-event-component.ts';

const POLL_IN_MILLISECONDS = 10_000;
const SETTLE_IN_MILLISECONDS = 100;

let app: AppOriginal;
let component: AutoRefreshEventComponent;
let isDocumentHidden: boolean;
let onEvents: ReturnType<typeof vi.fn<(events: readonly AutoRefreshEvent[]) => void>>;

describe('AutoRefreshEventComponent', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 0, 1, 23, 0, 0));
    isDocumentHidden = false;
    vi.spyOn(document, 'hidden', 'get').mockImplementation(() => isDocumentHidden);
    onEvents = vi.fn();
    app = App.createConfigured__().asOriginalType__();
    component = new AutoRefreshEventComponent({ app, onEvents });
    component.load();
  });

  afterEach(() => {
    component.unload();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('should report nothing while the day and the focus stay the same', () => {
    vi.advanceTimersByTime(POLL_IN_MILLISECONDS * 3);
    expect(onEvents).not.toHaveBeenCalled();
  });

  it('should report a day change once', () => {
    vi.setSystemTime(new Date(2026, 0, 2, 0, 0, 1));
    vi.advanceTimersByTime(POLL_IN_MILLISECONDS * 3);
    expect(onEvents.mock.calls).toEqual([[[AutoRefreshEvent.DayChange]]]);
  });

  it('should report a return from another application once', () => {
    switchFocus(false);
    expect(onEvents).not.toHaveBeenCalled();

    switchFocus(true);
    vi.advanceTimersByTime(POLL_IN_MILLISECONDS);
    expect(onEvents.mock.calls).toEqual([[[AutoRefreshEvent.WindowFocus]]]);
  });

  it('should report a return after midnight as both events together', () => {
    switchFocus(false);
    // Asleep over midnight: the clock moves and no timer runs.
    vi.setSystemTime(new Date(2026, 0, 2, 8, 0, 0));
    switchFocus(true);
    expect(onEvents.mock.calls).toEqual([[[AutoRefreshEvent.DayChange, AutoRefreshEvent.WindowFocus]]]);
  });

  it('should report a return on mobile when the page shows up only after the focus event', () => {
    switchFocus(false);
    window.dispatchEvent(new Event('focus'));
    vi.advanceTimersByTime(SETTLE_IN_MILLISECONDS);
    expect(onEvents).not.toHaveBeenCalled();

    isDocumentHidden = false;
    document.dispatchEvent(new Event('visibilitychange'));
    vi.advanceTimersByTime(SETTLE_IN_MILLISECONDS);
    expect(onEvents.mock.calls).toEqual([[[AutoRefreshEvent.WindowFocus]]]);
  });

  it('should not report a move between two Obsidian windows', () => {
    window.dispatchEvent(new Event('blur'));
    window.dispatchEvent(new Event('focus'));
    vi.advanceTimersByTime(SETTLE_IN_MILLISECONDS);
    expect(onEvents).not.toHaveBeenCalled();
  });

  it('should ask Electron for the focus of the whole application on desktop', () => {
    const getFocusedWindow = vi.fn((): null | object => ({}));
    vi.stubGlobal('electron', castTo<typeof window.electron>({ remote: { BrowserWindow: { getFocusedWindow } } }));

    // The main window is minimized while a pop-out window has the focus: the page is hidden, Obsidian is in use.
    switchFocus(false);
    switchFocus(true);
    expect(onEvents).not.toHaveBeenCalled();

    getFocusedWindow.mockReturnValue(null);
    switchFocus(false);
    getFocusedWindow.mockReturnValue({});
    switchFocus(true);
    expect(onEvents.mock.calls).toEqual([[[AutoRefreshEvent.WindowFocus]]]);
  });

  it('should drop a scheduled check on unload', () => {
    switchFocus(false);
    isDocumentHidden = false;
    document.dispatchEvent(new Event('visibilitychange'));
    component.unload();
    vi.advanceTimersByTime(POLL_IN_MILLISECONDS);
    expect(onEvents).not.toHaveBeenCalled();
  });
});

function switchFocus(isFocused: boolean): void {
  isDocumentHidden = !isFocused;
  window.dispatchEvent(new Event(isFocused ? 'focus' : 'blur'));
  vi.advanceTimersByTime(SETTLE_IN_MILLISECONDS);
}
