import type { MarkdownView } from 'obsidian';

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
  shouldAutoRefreshOnFileChange: boolean;
  // eslint-disable-next-line typescript-dev-toolkit/readonly-interface-members -- The test edits the plugin's live settings.
  shouldUseQuickMarkdownViewRefresh: boolean;
}

describe('Smoke test', () => {
  it('should load plugin on Desktop', () => {
    const vault = getTemporaryVault();
    expect(vault.path).toBeTruthy();
  });
});

describe('Pause and resume auto refresh', () => {
  it('should pause file-change refresh from the command and catch up when resumed from the status bar', async () => {
    const NOTE_PATH = 'Paused note.md';

    const vault = getTemporaryVault();
    vault.populate({ [NOTE_PATH]: 'Original\n' });
    await vault.syncToDevice();

    const result = await evalInObsidian({
      async callback({ app, lib: { clickElement, waitUntil }, notePath }) {
        const COMMAND_ID = 'refresh-preview:toggle-auto-refresh-pause';
        const SETTLE_DELAY_IN_MILLISECONDS = 1000;

        // The settings component is protected on the plugin class; the test reaches it the way the demo vault does.
        const plugin = app.plugins.plugins['refresh-preview'] as PluginWithSettings & typeof app.plugins.plugins[string];

        function getStatusText(): string {
          const statusBarItems = [...activeDocument.querySelectorAll<HTMLElement>('.status-bar-item')];
          const statusBarItem = statusBarItems.find((item) => item.textContent.startsWith('Auto refresh:'));
          return statusBarItem && statusBarItem.style.display !== 'none' ? statusBarItem.textContent : '';
        }

        await waitUntil({
          message: 'the staged note to appear in the vault',
          predicate: () => Boolean(app.vault.getFileByPath(notePath))
        });
        const file = app.vault.getFileByPath(notePath);
        if (!file) {
          throw new Error(`Note not found: ${notePath}`);
        }

        // `executeCommandById` answers `true` whenever the command does not throw, so ask the command itself.
        const isAvailableWithNothingConfigured = app.commands.findCommand(COMMAND_ID)?.checkCallback?.(true);
        const statusTextWithNothingConfigured = getStatusText();

        // A full rebuild rather than the quick re-render, so the refresh is counted on `rebuildView`, which
        // Obsidian itself never calls when a file changes.
        await plugin.pluginSettingsComponent.editAndSave((settings) => {
          settings.shouldAutoRefreshOnFileChange = true;
          settings.shouldUseQuickMarkdownViewRefresh = false;
        });

        const leaf = app.workspace.getLeaf(true);
        await leaf.openFile(file, { active: true, state: { mode: 'preview' } });
        await sleep(SETTLE_DELAY_IN_MILLISECONDS);

        let rebuildCount = 0;
        const originalRebuildView = leaf.rebuildView.bind(leaf);
        leaf.rebuildView = async (): Promise<void> => {
          rebuildCount++;
          await originalRebuildView();
        };

        const statusTextBeforePause = getStatusText();
        const isPauseExecuted = app.commands.executeCommandById(COMMAND_ID);
        await sleep(SETTLE_DELAY_IN_MILLISECONDS);
        const statusTextWhilePaused = getStatusText();

        await app.vault.modify(file, 'Changed while paused\n');
        await sleep(SETTLE_DELAY_IN_MILLISECONDS);
        const rebuildCountWhilePaused = rebuildCount;

        const statusBarItem = [...activeDocument.querySelectorAll<HTMLElement>('.status-bar-item')]
          .find((item) => item.textContent === 'Auto refresh: paused');
        if (!statusBarItem) {
          throw new Error('The auto refresh status-bar item was not found.');
        }
        await clickElement({ element: statusBarItem });
        await waitUntil({
          message: 'the resume to refresh the note changed while paused',
          predicate: () => rebuildCount > rebuildCountWhilePaused
        });
        const statusTextAfterResume = getStatusText();

        leaf.detach();
        await plugin.pluginSettingsComponent.editAndSave((settings) => {
          settings.shouldAutoRefreshOnFileChange = false;
          settings.shouldUseQuickMarkdownViewRefresh = true;
        });

        return {
          isAvailableWithNothingConfigured,
          isPauseExecuted,
          rebuildCountAfterResume: rebuildCount,
          rebuildCountWhilePaused,
          statusTextAfterResume,
          statusTextBeforePause,
          statusTextWhilePaused,
          statusTextWithNothingConfigured
        };
      },
      input: { notePath: NOTE_PATH },
      vaultPath: vault.path
    });

    expect(result).toEqual({
      isAvailableWithNothingConfigured: false,
      isPauseExecuted: true,
      rebuildCountAfterResume: 1,
      rebuildCountWhilePaused: 0,
      statusTextAfterResume: 'Auto refresh: on',
      statusTextBeforePause: 'Auto refresh: on',
      statusTextWhilePaused: 'Auto refresh: paused',
      statusTextWithNothingConfigured: ''
    });
  });
});

describe('Refresh active view', () => {
  it('should keep a note holding only properties unchanged in Live Preview', async () => {
    const NOTE_PATH = 'Properties only.md';
    const NOTE_CONTENT = '---\nfoo: bar\n---\n';

    const vault = getTemporaryVault();
    vault.populate({ [NOTE_PATH]: NOTE_CONTENT });
    await vault.syncToDevice();

    const result = await evalInObsidian({
      async callback({ app, lib: { waitUntil }, notePath }) {
        const SETTLE_DELAY_IN_MILLISECONDS = 1000;

        await waitUntil({
          message: 'the staged note to appear in the vault',
          predicate: () => Boolean(app.vault.getFileByPath(notePath))
        });

        const file = app.vault.getFileByPath(notePath);
        if (!file) {
          throw new Error(`Note not found: ${notePath}`);
        }

        // Live Preview: source mode with the source toggle off. The bug does not show in Reading view or Source mode.
        const leaf = app.workspace.getLeaf(true);
        await leaf.openFile(file, { active: true, state: { mode: 'source', source: false } });
        await sleep(SETTLE_DELAY_IN_MILLISECONDS);

        const isExecuted = app.commands.executeCommandById('refresh-preview:refresh-active-view');
        await sleep(SETTLE_DELAY_IN_MILLISECONDS);

        const view = leaf.view as MarkdownView;
        await view.save();
        const fileContent = await app.vault.read(file);
        const editorContent = view.editor.getValue();
        leaf.detach();

        return {
          editorContent,
          fileContent,
          isExecuted
        };
      },
      input: { notePath: NOTE_PATH },
      vaultPath: vault.path
    });

    expect(result).toEqual({
      editorContent: NOTE_CONTENT,
      fileContent: NOTE_CONTENT,
      isExecuted: true
    });
  });
});

describe('Show view type', () => {
  it.each([
    { isWrapped: false, viewType: 'sample-author/AVAILABLE_PLUGINS' },
    { isWrapped: true, viewType: `sample-author/${'AVAILABLE_PLUGINS_'.repeat(5)}` }
  ])('should show the whole view type in the width of the dialog (wrapped: $isWrapped)', async ({ isWrapped, viewType }) => {
    const vault = getTemporaryVault();

    const result = await evalInObsidian({
      async callback({ app, lib: { waitUntil }, obsidianModule: { ItemView }, viewType: type }) {
        // The copy button and its gap take the rest.
        const MIN_WIDTH_SHARE = 0.85;

        class LongTypeView extends ItemView {
          public override getDisplayText(): string {
            return 'Long type';
          }

          public override getViewType(): string {
            return type;
          }
        }

        function findMenuItem(): HTMLElement | null {
          return [...activeDocument.querySelectorAll<HTMLElement>('.menu-item')].find((item) => item.textContent === 'Show view type') ?? null;
        }

        app.viewRegistry.registerView(type, (leaf) => new LongTypeView(leaf));
        const leaf = app.workspace.getLeaf(true);
        try {
          await leaf.setViewState({ active: true, type });
          leaf.onOpenTabHeaderMenu(new MouseEvent('contextmenu'), leaf.tabHeaderEl);
          await waitUntil({
            message: 'the Show view type menu item to appear',
            predicate: () => Boolean(findMenuItem())
          });
          findMenuItem()?.click();

          await waitUntil({
            message: 'the view type dialog to open',
            predicate: () => Boolean(activeDocument.querySelector(':scope .modal .copyable-value-text'))
          });
          const valueEl = activeDocument.querySelector<HTMLElement>(':scope .modal .copyable-value-text');
          const contentEl = valueEl?.closest<HTMLElement>('.modal-content');
          const closeButton = contentEl?.querySelector<HTMLButtonElement>(':scope .modal-button-container button');
          if (!valueEl || !contentEl || !closeButton) {
            throw new Error('The view type dialog is not complete.');
          }

          const range = activeDocument.createRange();
          range.selectNodeContents(valueEl);
          const lineCount = new Set([...range.getClientRects()].map((rect) => rect.top)).size;
          // Layout widths, not client rects: the dialog is still scaling up as it opens.
          const widthShare = valueEl.offsetWidth / contentEl.clientWidth;
          const isCutOff = valueEl.scrollWidth > valueEl.clientWidth || valueEl.scrollHeight > valueEl.clientHeight;
          closeButton.click();

          return {
            isCutOff,
            isFillingDialog: widthShare > MIN_WIDTH_SHARE,
            isWrapped: lineCount > 1,
            text: valueEl.textContent
          };
        } finally {
          leaf.detach();
          app.viewRegistry.unregisterView(type);
        }
      },
      input: { viewType },
      vaultPath: vault.path
    });

    expect(result).toEqual({
      isCutOff: false,
      isFillingDialog: true,
      isWrapped,
      text: viewType
    });
  });
});
