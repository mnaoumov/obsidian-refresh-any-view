import { evalInObsidian } from 'obsidian-integration-testing';
import { getTemporaryVault } from 'obsidian-integration-testing/vitest-global-setup-plugin';
import {
  describe,
  expect,
  it
} from 'vitest';

interface PluginSettingsEditor {
  readonly editAndSave: (editor: (settings: SettingsPatch) => void) => Promise<void>;
}

interface PluginWithSettings {
  readonly pluginSettingsComponent: PluginSettingsEditor;
}

interface SettingsPatch {
  // eslint-disable-next-line typescript-dev-toolkit/readonly-interface-members -- The test edits the plugin's live settings.
  shouldAutoRefreshOnDayChange: boolean;
  // eslint-disable-next-line typescript-dev-toolkit/readonly-interface-members -- The test edits the plugin's live settings.
  shouldAutoRefreshOnWindowFocus: boolean;
}

describe('Auto refresh events', () => {
  it('should refresh on a return from another application and once on a day change, with the timer off', async () => {
    const vault = getTemporaryVault();

    const result = await evalInObsidian({
      async callback({ app, lib: { waitUntil }, obsidianModule: { ItemView } }) {
        const DAY_CHANGE_TIMEOUT_IN_MILLISECONDS = 15_000;
        const MILLISECONDS_IN_DAY = 86_400_000;
        const SETTLE_DELAY_IN_MILLISECONDS = 500;
        const VIEW_TYPE = 'auto-refresh-events-test';

        class DateView extends ItemView {
          public override getDisplayText(): string {
            return 'Date';
          }

          public override getViewType(): string {
            return VIEW_TYPE;
          }

          protected override async onOpen(): Promise<void> {
            await super.onOpen();
            this.contentEl.setText(new Date().toDateString());
          }
        }

        // The settings component is protected on the plugin class; the test reaches it the way the demo vault does.
        const plugin = app.plugins.plugins['refresh-preview'] as PluginWithSettings & typeof app.plugins.plugins[string];
        const originalElectron = window.electron;
        const OriginalDate = window.Date;
        let isAppFocused = true;

        // The harness window is off-screen and never loses the focus to another application, so the answer of Electron
        // is replaced and the event Chromium would send is dispatched.
        async function switchFocus(isFocused: boolean): Promise<void> {
          isAppFocused = isFocused;
          window.dispatchEvent(new Event(isFocused ? 'focus' : 'blur'));
          await sleep(SETTLE_DELAY_IN_MILLISECONDS);
        }

        function getText(): string {
          return leaf.view.containerEl.querySelector('.view-content')?.textContent ?? '';
        }

        app.viewRegistry.registerView(VIEW_TYPE, (viewLeaf) => new DateView(viewLeaf));
        const leaf = app.workspace.getLeaf(true);
        try {
          const remote: unknown = { BrowserWindow: { getFocusedWindow: () => isAppFocused ? {} : null } };
          window.electron = { ...originalElectron, remote: remote as typeof originalElectron.remote };

          await leaf.setViewState({ active: true, type: VIEW_TYPE });
          let rebuildCount = 0;
          const originalRebuildView = leaf.rebuildView.bind(leaf);
          leaf.rebuildView = async (): Promise<void> => {
            rebuildCount++;
            await originalRebuildView();
          };

          await switchFocus(false);
          await switchFocus(true);
          const rebuildCountWithSettingsOff = rebuildCount;

          await plugin.pluginSettingsComponent.editAndSave((settings) => {
            settings.shouldAutoRefreshOnWindowFocus = true;
          });
          // The focus moves to another Obsidian window: a blur, while Obsidian keeps the focus.
          window.dispatchEvent(new Event('blur'));
          await sleep(SETTLE_DELAY_IN_MILLISECONDS);
          await switchFocus(true);
          const rebuildCountAfterOwnWindow = rebuildCount;

          await switchFocus(false);
          await switchFocus(true);
          const rebuildCountAfterReturn = rebuildCount;

          await plugin.pluginSettingsComponent.editAndSave((settings) => {
            settings.shouldAutoRefreshOnDayChange = true;
            settings.shouldAutoRefreshOnWindowFocus = false;
          });
          const today = getText();
          window.Date = class extends OriginalDate {
            public constructor() {
              super(OriginalDate.now() + MILLISECONDS_IN_DAY);
            }
          } as typeof Date;
          const tomorrow = new Date().toDateString();
          await waitUntil({
            message: 'the day change to refresh the view',
            predicate: () => rebuildCount > rebuildCountAfterReturn,
            timeoutInMilliseconds: DAY_CHANGE_TIMEOUT_IN_MILLISECONDS
          });
          await switchFocus(false);
          await switchFocus(true);

          return {
            isShowingTomorrow: getText() === tomorrow && today !== tomorrow,
            rebuildCountAfterDayChange: rebuildCount,
            rebuildCountAfterOwnWindow,
            rebuildCountAfterReturn,
            rebuildCountWithSettingsOff
          };
        } finally {
          window.Date = OriginalDate;
          window.electron = originalElectron;
          leaf.detach();
          app.viewRegistry.unregisterView(VIEW_TYPE);
          await plugin.pluginSettingsComponent.editAndSave((settings) => {
            settings.shouldAutoRefreshOnDayChange = false;
            settings.shouldAutoRefreshOnWindowFocus = false;
          });
        }
      },
      vaultPath: vault.path
    });

    expect(result).toEqual({
      isShowingTomorrow: true,
      rebuildCountAfterDayChange: 2,
      rebuildCountAfterOwnWindow: 0,
      rebuildCountAfterReturn: 1,
      rebuildCountWithSettingsOff: 0
    });
  });
});
