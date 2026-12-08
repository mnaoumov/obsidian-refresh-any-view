/**
 * @file
 *
 * Records the README's hero film: a dashboard note whose block shows a count read from another note, that
 * other note changing while the dashboard keeps its old render, and the plugin's toolbar button
 * re-rendering the dashboard in place.
 *
 * The stale render here is real, not staged. Obsidian re-renders a note when ITS OWN file changes, which is
 * why the store screenshots could not show a stale view (see `screenshots.desktop-capture.integration.test.ts`).
 * A block that reads ANOTHER note is never re-rendered when that note changes, which is exactly the
 * `Dataview` query case the plugin exists for. The block is a code block processor the suite registers,
 * standing in for such a plugin.
 *
 * It writes PNG frames and a manifest into `demo-films/refresh-view/` through `startFilm()`, and
 * `npm run capture:films` then encodes them into `images/films/` with `encode-demo-films`. The frames are
 * ignored by git; the GIF, the MP4 and the poster are committed.
 *
 * **The film ends on the frame it began with**, so the GIF does not jump when it repeats: the last step
 * puts the count back and refreshes again. `encode-demo-films --loop=fail` refuses the film otherwise.
 *
 * Excluded from `npm run test:integration` by its file name, and routed by file to the
 * `capture-films:desktop` project in `scripts/vitest-config.ts`.
 */

import { startFilm } from '@mnaoumov/obsidian-dev-toolkit/demo-films/film-recorder';
import { join } from 'node:path';
import process from 'node:process';
import {
  applyObsidianTheme,
  captureObsidianScreenshot,
  evalInObsidian,
  pollInObsidian,
  readPngDimensions
} from 'obsidian-integration-testing';
import { getTemporaryVault } from 'obsidian-integration-testing/vitest-global-setup-plugin';
import {
  beforeAll,
  describe,
  expect,
  it
} from 'vitest';

/**
 * The plugin's manifest id, which does NOT match the repository name.
 */
const PLUGIN_ID = 'refresh-preview';

/**
 * The README film shape: 1200x720 CSS pixels, shown at width 600.
 */
const WIDTH_IN_PIXELS = 1200;
const HEIGHT_IN_PIXELS = 720;

const FILMS_DIRECTORY = join(process.cwd(), 'demo-films');
const FILM_NAME = 'refresh-view';

const DASHBOARD_PATH = 'Dashboard.md';
const ORDERS_PATH = 'Orders.md';
const BLOCK_LANGUAGE = 'open-orders';
const BLOCK_CLASS = 'demo-open-orders';
/**
 * The block as the reading view renders it, never the copy in the leaf's hidden source view.
 */
const BLOCK_SELECTOR = `.markdown-reading-view .${BLOCK_CLASS}`;
const ORDERS_LINE_PREFIX = 'Open orders: ';
const FIRST_COUNT = 3;
const SECOND_COUNT = 5;

const REFRESH_LABEL = 'Refresh view';

/**
 * A render settle: a poll can say the state behind a frame has arrived, never that its pixels have.
 */
const SETTLE_DELAY_IN_MILLISECONDS = 900;

const WAIT_TIMEOUT_IN_MILLISECONDS = 60_000;

beforeAll(async () => {
  const vault = getTemporaryVault();

  vault.populate({
    [DASHBOARD_PATH]: `# Dashboard\n\nA block that reads another note, like a \`Dataview\` query:\n\n\`\`\`${BLOCK_LANGUAGE}\n\`\`\`\n`,
    [ORDERS_PATH]: buildOrdersNote(FIRST_COUNT)
  });
  await vault.syncToDevice();

  await applyObsidianTheme({ theme: 'dark', vaultPath: vaultPath() });

  await evalInObsidian({
    callback({ app, blockClass, blockLanguage, ordersLinePrefix, ordersPath, pluginId }): void {
      const plugin = app.plugins.getPlugin(pluginId);
      if (!plugin) {
        throw new Error(`${pluginId} is not loaded.`);
      }
      // Registered on the plugin under test only so it unloads with it: it stands in for a plugin such as
      // `Dataview`, whose block reads another note and is never re-rendered when that note changes.
      plugin.registerMarkdownCodeBlockProcessor(blockLanguage, async (_source, el) => {
        const orders = app.vault.getFileByPath(ordersPath);
        const content = orders ? await app.vault.read(orders) : '';
        const line = content.split('\n').find((candidate) => candidate.startsWith(ordersLinePrefix)) ?? '';
        el.createDiv({ cls: ['callout', blockClass], text: line.replaceAll('**', '') });
      });
    },
    input: {
      blockClass: BLOCK_CLASS,
      blockLanguage: BLOCK_LANGUAGE,
      ordersLinePrefix: ORDERS_LINE_PREFIX,
      ordersPath: ORDERS_PATH,
      pluginId: PLUGIN_ID
    },
    vaultPath: vaultPath()
  });

  await pollInObsidian({
    input: { dashboardPath: DASHBOARD_PATH, ordersPath: ORDERS_PATH },
    poll({ app }): boolean {
      return app.workspace.getLeavesOfType('markdown').length === 2;
    },
    async start({ app, dashboardPath, lib: { useVaultConfig }, ordersPath }): Promise<void> {
      app.workspace.leftSplit.collapse();
      app.workspace.rightSplit.collapse();
      // Each note's own `#` heading already titles it, so the inline title would show the name twice.
      // The capture vault is thrown away after the run, so the override is never restored.
      await useVaultConfig({ values: { showInlineTitle: false } });
      app.updateInlineTitleDisplay();
      const orders = app.vault.getFileByPath(ordersPath);
      const dashboard = app.vault.getFileByPath(dashboardPath);
      if (!orders || !dashboard) {
        return;
      }
      // The current tab takes Orders, so no empty tab is left behind; Dashboard opens in a split beside it.
      const ordersLeaf = app.workspace.getLeaf(false);
      await ordersLeaf.openFile(orders, { active: true, state: { mode: 'preview' } });
      const dashboardLeaf = app.workspace.getLeaf('split', 'vertical');
      await dashboardLeaf.openFile(dashboard, { active: true, state: { mode: 'preview' } });
    },
    timeoutInMilliseconds: WAIT_TIMEOUT_IN_MILLISECONDS,
    timeoutMessage: 'the two notes never opened side by side',
    until: (isReady: boolean): boolean => isReady,
    vaultPath: vaultPath()
  });

  await waitForBlockText(FIRST_COUNT);
});

describe('desktop demo film', () => {
  it('refresh-view - re-render a stale view in place', async () => {
    const film = await startFilm({ filmsFolder: FILMS_DIRECTORY, name: FILM_NAME, theme: 'dark' });

    await film.shot(await shoot(), { caption: 'Dashboard shows a count read from Orders', hold: 1.5 });

    await setOrdersCount(SECOND_COUNT);
    expect(await readBlockText()).toBe(`${ORDERS_LINE_PREFIX}${String(FIRST_COUNT)}`);
    await film.shot(await shoot(), { caption: 'Orders changes, but Dashboard still shows its old render', hold: 2 });

    await clickRefresh();
    await waitForBlockText(SECOND_COUNT);
    await film.shot(await shoot(), { caption: 'One click on Refresh view re-renders it in place', hold: 2 });

    await setOrdersCount(FIRST_COUNT);
    await clickRefresh();
    await waitForBlockText(FIRST_COUNT);
    await film.shot(await shoot(), { caption: 'Dashboard shows a count read from Orders', hold: 0.5 });

    const manifest = await film.finish();
    expect(manifest.frames).toHaveLength(4);
  });
});

function buildOrdersNote(count: number): string {
  return `# Orders\n\n${ORDERS_LINE_PREFIX}**${String(count)}**\n`;
}

/**
 * Clicks the plugin's toolbar button on the dashboard's view.
 */
async function clickRefresh(): Promise<void> {
  await evalInObsidian({
    callback({ app, dashboardPath, obsidianModule, refreshLabel }): void {
      const leaf = app.workspace.getLeavesOfType('markdown')
        .find((candidate) => candidate.view instanceof obsidianModule.MarkdownView && candidate.view.file?.path === dashboardPath);
      const button = [...(leaf?.view.containerEl.querySelectorAll<HTMLElement>(':scope .view-actions .clickable-icon') ?? [])]
        .find((candidate) => candidate.getAttribute('aria-label') === refreshLabel);
      if (!button) {
        throw new Error('The dashboard has no Refresh view button.');
      }
      button.click();
    },
    input: { dashboardPath: DASHBOARD_PATH, refreshLabel: REFRESH_LABEL },
    vaultPath: vaultPath()
  });
}

/**
 * Reads the block's text as the dashboard's reading view shows it.
 *
 * The leaf also keeps a hidden source view that renders the same block once and is never refreshed, so a
 * query over the whole document can read that stale copy instead of the one on screen.
 *
 * @returns The block's text, or an empty string while the reading view has none.
 */
async function readBlockText(): Promise<string> {
  return await evalInObsidian({
    callback({ blockSelector }): string {
      return document.querySelector(blockSelector)?.textContent ?? '';
    },
    input: { blockSelector: BLOCK_SELECTOR },
    vaultPath: vaultPath()
  });
}

/**
 * Rewrites the count in Orders and waits until its own view shows it, then for a settle, so a stale
 * Dashboard frame is shot after Obsidian has had every chance to re-render.
 *
 * @param count - The new count.
 */
async function setOrdersCount(count: number): Promise<void> {
  await pollInObsidian({
    input: { content: buildOrdersNote(count), expected: `${ORDERS_LINE_PREFIX}${String(count)}`, ordersPath: ORDERS_PATH },
    poll({ app, expected, obsidianModule, ordersPath }): boolean {
      const leaf = app.workspace.getLeavesOfType('markdown')
        .find((candidate) => candidate.view instanceof obsidianModule.MarkdownView && candidate.view.file?.path === ordersPath);
      return leaf?.view.containerEl.querySelector('.markdown-preview-view')?.textContent.includes(expected) ?? false;
    },
    async start({ app, content, ordersPath }): Promise<void> {
      const orders = app.vault.getFileByPath(ordersPath);
      if (orders) {
        await app.vault.modify(orders, content);
      }
    },
    timeoutInMilliseconds: WAIT_TIMEOUT_IN_MILLISECONDS,
    timeoutMessage: 'Orders never showed the new count',
    until: (isShown: boolean): boolean => isShown,
    vaultPath: vaultPath()
  });
  await settle();
}

async function settle(): Promise<void> {
  await evalInObsidian({
    async callback({ settleDelayInMilliseconds }): Promise<void> {
      await sleep(settleDelayInMilliseconds);
    },
    input: { settleDelayInMilliseconds: SETTLE_DELAY_IN_MILLISECONDS },
    vaultPath: vaultPath()
  });
}

async function shoot(): Promise<Uint8Array> {
  const bytes = await captureObsidianScreenshot({
    heightInPixels: HEIGHT_IN_PIXELS,
    vaultPath: vaultPath(),
    widthInPixels: WIDTH_IN_PIXELS
  });

  expect(readPngDimensions(bytes)).toStrictEqual({
    heightInPixels: HEIGHT_IN_PIXELS,
    widthInPixels: WIDTH_IN_PIXELS
  });

  return bytes;
}

function vaultPath(): string {
  return getTemporaryVault().path;
}

async function waitForBlockText(count: number): Promise<void> {
  const expected = `${ORDERS_LINE_PREFIX}${String(count)}`;
  await pollInObsidian({
    input: { blockSelector: BLOCK_SELECTOR },
    poll({ blockSelector }): string {
      return document.querySelector(blockSelector)?.textContent ?? '';
    },
    timeoutInMilliseconds: WAIT_TIMEOUT_IN_MILLISECONDS,
    timeoutMessage: 'the dashboard block never showed the expected count',
    until: (text: string): boolean => text === expected,
    vaultPath: vaultPath()
  });
  await settle();
}
