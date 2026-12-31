/**
 * @file
 *
 * Watches for the two moments a view can go stale with no file change: the local calendar day changes, and Obsidian
 * regains the focus from another application.
 */

import type { App } from 'obsidian';

import { AllWindowsEventComponent } from '@mnaoumov/obsidian-lib/components/all-windows-event-component';
import { castTo } from '@mnaoumov/typescript-lib/object-utils';

/**
 * A moment that can trigger automatic refresh.
 */
export enum AutoRefreshEvent {
  DayChange = 'DayChange',
  WindowFocus = 'WindowFocus'
}

interface AutoRefreshEventComponentConstructorParams {
  readonly app: App;

  /**
   * Called with the events that happened together, so one refresh can serve them all.
   *
   * @param events - The events. Never empty.
   */
  readonly onEvents: (events: readonly AutoRefreshEvent[]) => void;
}

interface MaybeElectronGlobal {
  readonly electron?: typeof window.electron;
}

/**
 * Reports each {@link AutoRefreshEvent}, whatever the settings are.
 */
export class AutoRefreshEventComponent extends AllWindowsEventComponent {
  private calendarDate = '';
  private isAppFocused = false;
  private readonly onEvents: (events: readonly AutoRefreshEvent[]) => void;
  private scheduledCheckTimeoutId: null | number = null;

  public constructor(params: AutoRefreshEventComponentConstructorParams) {
    super(params.app);
    this.onEvents = params.onEvents;
  }

  public override onload(): void {
    super.onload();
    this.calendarDate = getCalendarDate();
    this.isAppFocused = checkAppFocused();

    this.registerAllWindowsDomEvent({ callback: this.scheduleCheck.bind(this), type: 'blur' });
    this.registerAllWindowsDomEvent({ callback: this.scheduleCheck.bind(this), type: 'focus' });
    this.registerAllDocumentsDomEvent({ callback: this.scheduleCheck.bind(this), type: 'visibilitychange' });
    this.register(this.cancelScheduledCheck.bind(this));

    // A short poll rather than one timeout set for midnight, which would be late after sleep or a clock change. It also
    // catches a switch to another application from an embedded web page, which blurs no Obsidian window.
    const POLL_INTERVAL_IN_MILLISECONDS = 10_000;
    this.registerInterval(window.setInterval(this.check.bind(this), POLL_INTERVAL_IN_MILLISECONDS));
  }

  private cancelScheduledCheck(): void {
    if (this.scheduledCheckTimeoutId === null) {
      return;
    }
    window.clearTimeout(this.scheduledCheckTimeoutId);
    this.scheduledCheckTimeoutId = null;
  }

  private check(): void {
    const events: AutoRefreshEvent[] = [];

    const calendarDate = getCalendarDate();
    if (calendarDate !== this.calendarDate) {
      this.calendarDate = calendarDate;
      events.push(AutoRefreshEvent.DayChange);
    }

    const wasAppFocused = this.isAppFocused;
    this.isAppFocused = checkAppFocused();
    if (this.isAppFocused && !wasAppFocused) {
      events.push(AutoRefreshEvent.WindowFocus);
    }

    if (events.length > 0) {
      this.onEvents(events);
    }
  }

  /**
   * Checks once the focus has settled. A move between two Obsidian windows, or into an embedded web page, also blurs a
   * window, and only the state after the move tells it from a switch to another application.
   */
  private scheduleCheck(): void {
    const FOCUS_SETTLE_DELAY_IN_MILLISECONDS = 100;
    this.cancelScheduledCheck();
    this.scheduledCheckTimeoutId = window.setTimeout(() => {
      this.scheduledCheckTimeoutId = null;
      this.check();
    }, FOCUS_SETTLE_DELAY_IN_MILLISECONDS);
  }
}

/**
 * Whether Obsidian is the application in use. On desktop Electron answers for all its windows, including Settings in its
 * own window and a window whose embedded web page has the focus. Mobile has no Electron and only one window, which is
 * hidden while another application is in front. Its `document.hasFocus()` stays `true` even then, so it cannot tell.
 *
 * @returns Whether Obsidian is in use.
 */
function checkAppFocused(): boolean {
  const { electron } = castTo<MaybeElectronGlobal>(window);
  return electron ? electron.remote.BrowserWindow.getFocusedWindow() !== null : !activeDocument.hidden;
}

function getCalendarDate(): string {
  return new Date().toDateString();
}
