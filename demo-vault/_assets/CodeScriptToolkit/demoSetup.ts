import type { App } from 'obsidian';

import {
  configureCommunityPlugin,
  installConfigureEnableCommunityPlugin
} from '@mnaoumov/obsidian-lib/community-plugins';
import {
  asCodeBlock,
  createFragmentWithCodeBlocks
} from '@mnaoumov/obsidian-lib/html-element';
import { Notice } from 'obsidian';

// The plugin's manifest id is `refresh-preview`, not the repo name — commands and `data.json` are
// keyed by it.
const PLUGIN_ID = 'refresh-preview';
const DATAVIEW_PLUGIN_ID = 'dataview';
const DATAVIEW_PLUGIN_NAME = 'Dataview';

interface DemoSettingsPatch {
  readonly autoRefreshIntervalInSeconds?: number;
  readonly autoRefreshMode?: string;
  readonly shouldAutoRefreshMarkdownViewInSourceMode?: boolean;
  readonly shouldAutoRefreshOnDayChange?: boolean;
  readonly shouldAutoRefreshOnFileChange?: boolean;
  readonly shouldAutoRefreshOnWindowFocus?: boolean;
  readonly shouldUseQuickMarkdownViewRefresh?: boolean;
}

/**
 * Applies a settings patch to the plugin.
 *
 * `configureCommunityPlugin` routes through the plugin's own `editAndSave` when it is loaded, so the
 * change applies live — no window reload, and no writing `data.json` behind a running plugin's back
 * (which it would overwrite from memory as it unloads).
 *
 * Manual equivalent: change the same setting in **Settings -> Community plugins -> `Refresh Any View`**.
 */
export async function changeSettings(app: App, patch: DemoSettingsPatch): Promise<void> {
  await configureCommunityPlugin({ app, pluginId: PLUGIN_ID, settings: patch });
  new Notice('Applied the setting. It is live — no reload needed.');
}

/**
 * Runs the plugin's `Copy active view type` command.
 *
 * Manual equivalent: `Refresh Any View: Copy active view type` in the Command Palette.
 */
export function copyActiveViewType(app: App): void {
  app.commands.executeCommandById(`${PLUGIN_ID}:copy-active-view-type`);
}

/**
 * Installs and enables `Dataview`, so this vault has some genuinely dynamic content to refresh.
 *
 * Without it the `dataviewjs` block below renders as a plain code fence and there is nothing stale to
 * fix — which is the one thing this plugin's demo actually needs and the vault could not ship, since
 * bundling another author's plugin is not ours to do.
 *
 * Manual equivalent: **Settings -> Community plugins -> Browse**, search for `Dataview`, install and
 * enable it.
 */
export async function installDataview(app: App): Promise<void> {
  new Notice(createFragmentWithCodeBlocks(`Installing ${asCodeBlock(DATAVIEW_PLUGIN_NAME)}...`));
  await installConfigureEnableCommunityPlugin({ app, pluginId: DATAVIEW_PLUGIN_ID });
  new Notice(createFragmentWithCodeBlocks(`${asCodeBlock(DATAVIEW_PLUGIN_NAME)} is enabled. Switch this note to Reading mode to see a live timestamp.`));
}

/**
 * Opens a note in the active tab in **Reading** mode, where rendered content is what a refresh redraws.
 *
 * Manual equivalent: open the note, then switch it to Reading mode with the book icon in the view's
 * top-right toolbar, or `Toggle reading view` (`Ctrl/Cmd + E`).
 */
export async function openInReadingMode(app: App, notePath: string): Promise<void> {
  const file = app.vault.getFileByPath(notePath);
  if (!file) {
    new Notice(`Note not found: ${notePath}`);
    return;
  }
  await app.workspace.getLeaf(false).openFile(file, { active: true, state: { mode: 'preview' } });
}

/**
 * Runs the plugin's `Refresh active view` command.
 *
 * Manual equivalent: the circular-arrows button in the view's top-right toolbar, or
 * `Refresh Any View: Refresh active view` in the Command Palette.
 */
export function refreshActiveView(app: App): void {
  app.commands.executeCommandById(`${PLUGIN_ID}:refresh-active-view`);
}

/**
 * Runs the plugin's `Pause or resume auto refresh` command.
 *
 * Manual equivalent: `Refresh Any View: Pause or resume auto refresh` in the Command Palette, or a click on the
 * `Auto refresh` item in the status bar.
 */
export function toggleAutoRefreshPause(app: App): void {
  app.commands.executeCommandById(`${PLUGIN_ID}:toggle-auto-refresh-pause`);
}
