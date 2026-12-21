/**
 * @file
 *
 * Produces the desktop screenshots the community-store listing needs,
 * driving a staged note in a real Obsidian and writing
 * `images/screenshots/screenshot-desktop-N.png`.
 *
 * TWO shots. This plugin's subject is a NEGATIVE — a view that failed to update
 * — and a stale render cannot be staged from inside Obsidian at all: rewriting
 * the open note through `Vault.modify` OR through the vault adapter both reach
 * Obsidian's own file watcher, which re-renders the view before anything can be
 * photographed. A frame captioned "this view is stale" that is in fact showing a
 * freshly re-rendered view would be a lie, so the set shows the plugin's SURFACE
 * instead: the commands it registers, and the button it adds to every view.
 *
 * The shot count is a ceiling rather than a quota, and two honest frames beat
 * five with a staged lie among them.
 */

import type { WorkspaceSidedock } from 'obsidian';

import {
  mkdirSync,
  writeFileSync
} from 'node:fs';
import { join } from 'node:path';
import process from 'node:process';
import {
  applyObsidianTheme,
  captureObsidianScreenshot,
  evalInObsidian,
  labelScreenshot,
  readPngDimensions
} from 'obsidian-integration-testing';
import { getTemporaryVault } from 'obsidian-integration-testing/vitest-global-setup-plugin';
import {
  beforeAll,
  describe,
  expect,
  it
} from 'vitest';

const WIDTH_IN_PIXELS = 1200;
const HEIGHT_IN_PIXELS = 800;

/**
 * What the palette shot types. The bare `Refresh` matched every command
 * through the `Refresh Any View:` prefix, and the palette then ranks the
 * shortest name first, which put `Report a bug` and `Open demo vault` on top
 * of a frame captioned about refreshing. The verb after the prefix narrows it
 * to the refresh commands.
 */
const PALETTE_QUERY = 'Refresh Any View: Refresh';

/**
 * The rows the palette shot must show, top to bottom; the first is highlighted.
 */
const REFRESH_COMMAND_ROWS = [
  'Refresh Any View: Refresh active view',
  'Refresh Any View: Refresh all open views',
  'Refresh Any View: Refresh all visible views'
];

const SUBJECT_NOTE_PATH = 'Screenshots/Dashboard.md';

const IMAGES_DIRECTORY = join(process.cwd(), 'images', 'screenshots');

beforeAll(async () => {
  const vault = getTemporaryVault();

  vault.populate({ [SUBJECT_NOTE_PATH]: buildSubjectNote() });
  await vault.syncToDevice();

  // Not a bare `app.changeTheme`: that only schedules the config save, and a config reload landing first
  // drops the theme and shoots every frame light. `applyObsidianTheme` saves at once, and
  // `captureObsidianScreenshot` then refuses any frame that has left the theme.
  await applyObsidianTheme({ theme: 'dark', vaultPath: vaultPath() });

  await evalInObsidian({
    async callback({ app, lib: { useVaultConfig, waitUntil }, subjectNotePath }) {
      /*
       * Under the transport's ~30s per-closure cap, not at it. At 30_000 this ceiling was unreachable: the
       * whole eval is killed at the cap first, and reported as a bare transport timeout naming the harness
       * rather than the wait that overran — and the settle below shares the same budget, so the closure was
       * already over it before the wait began. What is waited on here lands in well under a second.
       */
      const SETTLE_TIMEOUT_IN_MILLISECONDS = 20_000;
      const SETTLE_DELAY_IN_MILLISECONDS = 1000;

      await waitUntil({
        message: 'the staged note to appear in the vault',
        predicate: () => Boolean(app.vault.getFileByPath(subjectNotePath)),
        timeoutInMilliseconds: SETTLE_TIMEOUT_IN_MILLISECONDS
      });

      // The note is the subject; the file explorer and an empty right dock would
      // otherwise take a third of a 1200x800 frame.
      app.workspace.leftSplit.collapse();
      (app.workspace.rightSplit as WorkspaceSidedock).setSize(0);
      app.workspace.rightSplit.collapse();

      // The capture vault is thrown away after the run, so the override is never restored.
      await useVaultConfig({ values: { showInlineTitle: false } });
      app.updateInlineTitleDisplay();

      await sleep(SETTLE_DELAY_IN_MILLISECONDS);
    },
    input: { subjectNotePath: SUBJECT_NOTE_PATH },
    vaultPath: vaultPath()
  });
});

describe('desktop store screenshots', () => {
  it('1 - the commands it registers', async () => {
    const palette = await openCommandPalette(PALETTE_QUERY);
    // The rows on screen, not the plugin's registered commands: a new command
    // whose name is shorter outranks the refresh ones under a loose query, and
    // the frame then leads with it under a caption about refreshing.
    expect(palette.rows).toStrictEqual(REFRESH_COMMAND_ROWS);
    expect(palette.selectedRow).toBe(REFRESH_COMMAND_ROWS[0]);
    await shoot(1, 'Refresh this view, the visible ones, or every open tab');
  });

  it('2 - the button the plugin adds to every view', async () => {
    // Second, because the button is a small icon in the corner and the frame
    // leans on its caption to point at it. Obsidian raises its tooltips from its
    // own hover handling, which a dispatched hover does not wake, so there is no
    // label in frame to carry it.
    const probe = await hoverRefreshButton();
    expect(probe).toMatchObject({ hasButton: true });
    await shoot(2, 'And a refresh button in every view, top right');
  });
});

/**
 * What the palette probe reports back: the rows the frame will show, top to
 * bottom, and the highlighted one.
 */
interface CommandPaletteProbe {
  readonly rows: readonly string[];
  readonly selectedRow: null | string;
}

/**
 * Builds the note the shots are framed on.
 *
 * @returns The note's Markdown.
 */
function buildSubjectNote(): string {
  return '# Dashboard\n\n'
    + 'A note whose content is generated when the view renders — a query result, an\n'
    + 'embedded note, output from another plugin, or simply the time it was last\n'
    + 'built.\n\n'
    + 'Reading: 12 units, taken at 09:00\n';
}

/**
 * Opens the staged note and hovers the toolbar button the plugin adds, so the
 * frame carries the tooltip that names it.
 *
 * @returns Whether the button was found.
 */
async function hoverRefreshButton(): Promise<unknown> {
  return await evalInObsidian({
    async callback({ app, lib: { hoverElement, pressKey, waitUntil }, subjectNotePath }) {
      const RENDER_TIMEOUT_IN_MILLISECONDS = 20_000;
      const SETTLE_DELAY_IN_MILLISECONDS = 1500;

      // The previous shot leaves its command palette open, and a modal over the
      // toolbar takes the hover meant for the button. This frame used to be shot
      // with the palette still on screen, because the hover resolved quietly.
      if (document.querySelector('.modal-container')) {
        // A modal closes on the next frame; this is headroom, not an expectation.
        const CLOSE_TIMEOUT_IN_MILLISECONDS = 3000;
        await pressKey({ key: 'Escape' });
        await waitUntil({
          message: 'the command palette to close',
          predicate: () => !document.querySelector('.modal-container'),
          timeoutInMilliseconds: CLOSE_TIMEOUT_IN_MILLISECONDS
        });
      }

      const file = app.vault.getFileByPath(subjectNotePath);
      if (!file) {
        throw new Error(`Note is missing from the vault: ${subjectNotePath}`);
      }

      const leaf = app.workspace.getLeaf(false);
      await leaf.openFile(file);
      await leaf.setViewState({
        state: { file: subjectNotePath, mode: 'preview', source: false },
        type: 'markdown'
      });

      // Waiting for the PLUGIN'S button, not merely for the toolbar: the plugin
      // adds its icon a moment after the view renders, and looking before that
      // found an empty-handed toolbar and reported the button missing.
      await waitUntil({
        message: 'the refresh button to be added to the toolbar',
        predicate: () =>
          [...document.querySelectorAll('.view-actions .clickable-icon')]
            .some((candidate) => (candidate.getAttribute('aria-label') ?? '').toLowerCase().includes('refresh')),
        timeoutInMilliseconds: RENDER_TIMEOUT_IN_MILLISECONDS
      });

      // Found by the tooltip Obsidian puts on it rather than by icon class: the
      // icon is a lucide name that a version bump can rename, while the label is
      // the plugin's own and is what a reader recognizes.
      const button = [...document.querySelectorAll('.view-actions .clickable-icon')]
        .find((candidate) => (candidate.getAttribute('aria-label') ?? '').toLowerCase().includes('refresh'));

      if (button instanceof HTMLElement) {
        await hoverElement({ element: button });
      }

      await sleep(SETTLE_DELAY_IN_MILLISECONDS);

      return {
        hasButton: button instanceof HTMLElement,
        label: button?.getAttribute('aria-label') ?? null
      };
    },
    input: { subjectNotePath: SUBJECT_NOTE_PATH },
    vaultPath: vaultPath()
  });
}

/**
 * Opens the command palette and filters it to this plugin's commands.
 *
 * @param query - What to type into the palette.
 * @returns The rows left on screen and the highlighted one.
 */
async function openCommandPalette(query: string): Promise<CommandPaletteProbe> {
  return await evalInObsidian({
    async callback({ app, lib: { waitUntil }, query: text, subjectNotePath }) {
      const PALETTE_TIMEOUT_IN_MILLISECONDS = 15_000;
      const SETTLE_DELAY_IN_MILLISECONDS = 900;
      const RESIZE_SETTLE_DELAY_IN_MILLISECONDS = 2000;

      // Let the previous shot's capture settle: the device-metrics override it
      // sets and clears tears down anything opened too soon afterwards.
      await sleep(RESIZE_SETTLE_DELAY_IN_MILLISECONDS);

      // Over the note rather than an empty tab: the palette is the subject, but
      // A frame of it floating above 'New tab' looks like a fresh install.
      const file = app.vault.getFileByPath(subjectNotePath);
      if (file) {
        await app.workspace.getLeaf(false).openFile(file);
      }

      app.commands.executeCommandById('command-palette:open');

      await waitUntil({
        message: 'the command palette to open',
        predicate: () => Boolean(document.querySelector('.prompt input')),
        timeoutInMilliseconds: PALETTE_TIMEOUT_IN_MILLISECONDS
      });

      const input = document.querySelector('.prompt input');
      if (!(input instanceof HTMLInputElement)) {
        throw new TypeError('The command palette has no input.');
      }

      input.value = text;
      // The palette filters from its own `input` handler, so setting `value`
      // alone would leave every command in the vault on screen.
      input.dispatchEvent(new Event('input'));

      await sleep(SETTLE_DELAY_IN_MILLISECONDS);

      // Read off the rendered rows, so the shot asserts what the frame shows:
      // which commands are on screen, in which order, and which one is lit.
      // A row's title is the plugin name and the command name in two spans,
      // and the `: ` between them is drawn by CSS, so it is put back here to
      // read the row as the frame shows it.
      function readRow(item: Element | null): null | string {
        const title = item?.querySelector('.suggestion-title');
        return title ? [...title.children].map((part) => part.textContent.trim()).join(': ') : null;
      }

      return {
        rows: [...document.querySelectorAll('.prompt .suggestion-item')].map((item) => readRow(item) ?? ''),
        selectedRow: readRow(document.querySelector('.prompt .suggestion-item.is-selected'))
      };
    },
    input: { query, subjectNotePath: SUBJECT_NOTE_PATH },
    vaultPath: vaultPath()
  });
}

/**
 * Captures the window, captions it, and writes it as
 * `images/screenshots/screenshot-desktop-<index>.png`.
 *
 * @param index - The 1-based listing position.
 * @param caption - The caption drawn across the bottom of the frame.
 */
async function shoot(index: number, caption: string): Promise<void> {
  const bytes = await captureObsidianScreenshot({
    heightInPixels: HEIGHT_IN_PIXELS,
    vaultPath: vaultPath(),
    widthInPixels: WIDTH_IN_PIXELS
  });

  const labeled = await labelScreenshot(bytes, { text: caption });

  expect(readPngDimensions(labeled)).toStrictEqual({
    heightInPixels: HEIGHT_IN_PIXELS,
    widthInPixels: WIDTH_IN_PIXELS
  });

  mkdirSync(IMAGES_DIRECTORY, { recursive: true });
  writeFileSync(join(IMAGES_DIRECTORY, `screenshot-desktop-${String(index)}.png`), labeled);
}

function vaultPath(): string {
  return getTemporaryVault().path;
}
