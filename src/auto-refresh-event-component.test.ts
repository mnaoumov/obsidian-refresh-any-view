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
let isDocumentFocused: boolean;
let onEvents: ReturnType<typeof vi.fn<(events: readonly AutoRefreshEvent[]) => void>>;

describe('AutoRefreshEventComponent', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 0, 1, 23, 0, 0));
    isDocumentFocused = true;
    vi.spyOn(document, 'hasFocus').mockImplementation(() => isDocumentFocused);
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

  it('should not report a move between two Obsidian windows', () => {
    window.dispatchEvent(new Event('blur'));
    window.dispatchEvent(new Event('focus'));
    vi.advanceTimersByTime(SETTLE_IN_MILLISECONDS);
    expect(onEvents).not.toHaveBeenCalled();
  });

  it('should ask Electron for the focus of the whole application on desktop', () => {
    const getFocusedWindow = vi.fn((): null | object => ({}));
    vi.stubGlobal('electron', castTo<typeof window.electron>({ remote: { BrowserWindow: { getFocusedWindow } } }));

    // The focus is in an embedded web page or in Settings: the document has lost it, Obsidian has not.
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
    isDocumentFocused = true;
    window.dispatchEvent(new Event('focus'));
    component.unload();
    vi.advanceTimersByTime(POLL_IN_MILLISECONDS);
    expect(onEvents).not.toHaveBeenCalled();
  });
});

function switchFocus(isFocused: boolean): void {
  isDocumentFocused = isFocused;
  window.dispatchEvent(new Event(isFocused ? 'focus' : 'blur'));
  vi.advanceTimersByTime(SETTLE_IN_MILLISECONDS);
}
