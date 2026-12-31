/**
 * @file
 *
 * Sends the real app to the background and back, and moves the device to another calendar day, because what a WebView
 * reports then is the very thing under test: its document says it has the focus even in the background.
 */

import {
  evalInObsidian,
  resolveEmulatorDeviceId,
  runAdbText
} from 'obsidian-integration-testing';
import { getTemporaryVault } from 'obsidian-integration-testing/vitest-global-setup-plugin';
import {
  afterAll,
  beforeAll,
  describe,
  expect,
  it,
  vi
} from 'vitest';

interface PluginSettingsEditor {
  readonly editAndSave: (editor: (settings: SettingsPatch) => void) => Promise<void>;
}

interface PluginWithSettings {
  readonly pluginSettingsComponent: PluginSettingsEditor;
}

interface Settings {
  readonly shouldAutoRefreshOnDayChange: boolean;
  readonly shouldAutoRefreshOnWindowFocus: boolean;
}

interface SettingsPatch {
  // eslint-disable-next-line typescript-dev-toolkit/readonly-interface-members -- The test edits the plugin's live settings.
  shouldAutoRefreshOnDayChange: boolean;
  // eslint-disable-next-line typescript-dev-toolkit/readonly-interface-members -- The test edits the plugin's live settings.
  shouldAutoRefreshOnWindowFocus: boolean;
}

interface ViewState {
  readonly buildCount: number;
  readonly deviceDate: string;
  readonly hiddenCount: number;
  readonly text: string;
}

const APP_PACKAGE = 'md.obsidian';
const AVD_NAME = 'obsidian_test';
const TEST_TIMEOUT_IN_MILLISECONDS = 180_000;
const VIEW_TYPE = 'auto-refresh-events-test';

// These names have inverted signs: UTC-11 and UTC+14. They are 25 hours apart, so the calendar day always differs.
const EARLIEST_TIME_ZONE = 'Etc/GMT+11';
const LATEST_TIME_ZONE = 'Etc/GMT-14';

let deviceId = '';
let originalTimeZone = '';
let vaultPath = '';

describe('Auto refresh events', () => {
  beforeAll(async () => {
    vaultPath = getTemporaryVault().path;
    deviceId = await resolveEmulatorDeviceId({ avdName: AVD_NAME });
    originalTimeZone = await runShell('getprop', 'persist.sys.timezone');
    await setTimeZone(EARLIEST_TIME_ZONE);
    await openDateView();
  });

  afterAll(async () => {
    await setTimeZone(originalTimeZone);
    await changeSettings({ shouldAutoRefreshOnDayChange: false, shouldAutoRefreshOnWindowFocus: false });
    await evalInObsidian({
      callback({ app, VIEW_TYPE: viewType }) {
        app.workspace.detachLeavesOfType(viewType);
        app.viewRegistry.unregisterView(viewType);
      },
      input: { VIEW_TYPE },
      vaultPath
    });
  });

  it('should refresh on a return from another application only when the setting is on', async () => {
    await leaveAndReturn();
    expect(await getStateAfterReturn(1)).toMatchObject({ buildCount: 1 });

    await changeSettings({ shouldAutoRefreshOnDayChange: false, shouldAutoRefreshOnWindowFocus: true });
    await leaveAndReturn();
    expect(await getStateAfterReturn(2)).toMatchObject({ buildCount: 2 });
  }, TEST_TIMEOUT_IN_MILLISECONDS);

  it('should show the new day after the day changed in the background', async () => {
    await changeSettings({ shouldAutoRefreshOnDayChange: true, shouldAutoRefreshOnWindowFocus: false });
    const before = await getState();

    await leaveAndReturn(async () => {
      await setTimeZone(LATEST_TIME_ZONE);
    });
    const after = await getStateAfterReturn(before.hiddenCount + 1);

    expect(after.deviceDate).not.toBe(before.deviceDate);
    expect(after.text).toBe(after.deviceDate);
    expect(after.buildCount).toBe(before.buildCount + 1);
  }, TEST_TIMEOUT_IN_MILLISECONDS);
});

async function changeSettings(settings: Settings): Promise<void> {
  await evalInObsidian({
    async callback({ app, shouldAutoRefreshOnDayChange, shouldAutoRefreshOnWindowFocus }) {
      // The settings component is protected on the plugin class; the test reaches it the way the demo vault does.
      const plugin = app.plugins.plugins['refresh-preview'] as PluginWithSettings & typeof app.plugins.plugins[string];
      await plugin.pluginSettingsComponent.editAndSave((patch) => {
        patch.shouldAutoRefreshOnDayChange = shouldAutoRefreshOnDayChange;
        patch.shouldAutoRefreshOnWindowFocus = shouldAutoRefreshOnWindowFocus;
      });
    },
    input: { ...settings },
    vaultPath
  });
}

async function getState(): Promise<ViewState> {
  return await evalInObsidian({
    callback({ app, VIEW_TYPE: viewType }) {
      const { dataset } = activeDocument.body;
      return {
        buildCount: Number(dataset['autoRefreshBuildCount']),
        deviceDate: new Date().toDateString(),
        hiddenCount: Number(dataset['autoRefreshHiddenCount']),
        text: app.workspace.getLeavesOfType(viewType)[0]?.view.containerEl.querySelector('.view-content')?.textContent ?? ''
      };
    },
    input: { VIEW_TYPE },
    vaultPath
  });
}

/**
 * Reads the state once a refresh had the time to run.
 *
 * @param hiddenCount - How often the app must have been in the background by now. It proves that the app really left.
 * @returns The state.
 */
async function getStateAfterReturn(hiddenCount: number): Promise<ViewState> {
  await evalInObsidian({
    async callback({ hiddenCount: expectedHiddenCount, lib: { waitUntil } }) {
      // Longer than the plugin's 10-second poll, so a second refresh for the same return would be counted too.
      const POLL_SETTLE_DELAY_IN_MILLISECONDS = 12_000;
      await waitUntil({
        message: 'the app to be visible again after the background',
        predicate: () => !activeDocument.hidden && Number(activeDocument.body.dataset['autoRefreshHiddenCount']) === expectedHiddenCount
      });
      await sleep(POLL_SETTLE_DELAY_IN_MILLISECONDS);
    },
    input: { hiddenCount },
    vaultPath
  });
  return await getState();
}

async function leaveAndReturn(actInBackground?: () => Promise<void>): Promise<void> {
  // Android stops the page's timers about 30 seconds after it is hidden, so the stay is short of that.
  const BACKGROUND_STAY_IN_MILLISECONDS = 5000;
  await runShell('input', 'keyevent', 'KEYCODE_HOME');
  await vi.waitFor(async () => {
    expect(await runShell('dumpsys', 'activity', 'activities')).not.toMatch(new RegExp(`topResumedActivity=.*${APP_PACKAGE}`));
  }, { interval: 500, timeout: 15_000 });
  await actInBackground?.();
  await new Promise((resolve) => {
    setTimeout(resolve, BACKGROUND_STAY_IN_MILLISECONDS);
  });
  await runShell('am', 'start', '-n', `${APP_PACKAGE}/.MainActivity`);
}

async function openDateView(): Promise<void> {
  await evalInObsidian({
    async callback({ app, obsidianModule: { ItemView }, VIEW_TYPE: viewType }) {
      const { dataset } = activeDocument.body;
      dataset['autoRefreshBuildCount'] = '0';
      dataset['autoRefreshHiddenCount'] = '0';

      class DateView extends ItemView {
        public override getDisplayText(): string {
          return 'Date';
        }

        public override getViewType(): string {
          return viewType;
        }

        protected override async onOpen(): Promise<void> {
          await super.onOpen();
          this.contentEl.setText(new Date().toDateString());
          dataset['autoRefreshBuildCount'] = String(Number(dataset['autoRefreshBuildCount']) + 1);
        }
      }

      activeDocument.addEventListener('visibilitychange', () => {
        if (activeDocument.hidden) {
          dataset['autoRefreshHiddenCount'] = String(Number(dataset['autoRefreshHiddenCount']) + 1);
        }
      });
      app.viewRegistry.registerView(viewType, (leaf) => new DateView(leaf));
      await app.workspace.getLeaf(true).setViewState({ active: true, type: viewType });
    },
    input: { VIEW_TYPE },
    vaultPath
  });
}

async function runShell(...commandArguments: readonly string[]): Promise<string> {
  return await runAdbText({ commandArguments: ['shell', ...commandArguments], deviceId });
}

async function setTimeZone(timeZone: string): Promise<void> {
  await runShell('cmd', 'alarm', 'set-timezone', timeZone);
}
