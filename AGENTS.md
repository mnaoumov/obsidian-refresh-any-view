# AGENTS.md

## Filing an issue (for AI agents and humans)

Open issues through the [issue forms](https://github.com/mnaoumov/obsidian-refresh-any-view/issues/new/choose), not as blank issues.

Filing from the CLI or the API (`gh issue create --body`, or an AI agent filing for you) skips the form, and `gh issue create --template` cannot load an issue form. In that case, open the matching form in [`.github/ISSUE_TEMPLATE/`](https://github.com/mnaoumov/obsidian-refresh-any-view/tree/HEAD/.github/ISSUE_TEMPLATE), copy every field as a `### <label>` heading in the form's order, and fill in each one. Always state the plugin version, the Obsidian version and your operating system.

## The documentation site is the demo vault

`https://mnaoumov.dev/obsidian-refresh-any-view/` is built from `demo-vault/` by `npm run docs:build` (`buildPluginDocsSite` from `@mnaoumov/obsidian-dev-toolkit/docs-site/plugin-docs-site`, configured in `scripts/docs-site-config.ts`), and deployed by `.github/workflows/build-pages.yml` on each release or a dispatch on `main`. A numbered vault-root note becomes `guides/<slug>/` with its number dropped (`01 Refresh a view.md` is `guides/refresh-a-view/`), `00 Start.md` is the home page, and other notes are pages under `vault/`. Renaming a numbered note therefore moves its URL, which the README links to. The generated pages under `docs/src/content/docs/` are gitignored. A file under `_assets/` is never published, so a note embeds its media from `demo-vault/attachments/`.

## Testing notes

### The mobile screenshot capture suite

The mobile frames are captured by **two different routes**, and which route a frame takes is a decision about that frame rather than a style choice:

- **A frame whose subject is not a focused field captures the PAGE** (`captureObsidianScreenshot`), which is byte-reproducible: no status bar and no clock, so re-capturing an unchanged frame leaves no diff. A real phone shows no keyboard on such a screen either, so raising one would make the frame *less* true.
- **A frame whose subject IS a focused field captures the DEVICE** (`captureDeviceScreenshot`), with the soft keyboard raised first. A page capture cannot show a keyboard: it drives Appium in the WebView context, so it photographs the page, and the IME is a system window that is not part of the page. That left the command-palette frame as a search field over a large empty band, with the caption band — drawn across the bottom of the image — landing on the field and clipping the typed text. Do not put it back on the page capture, and do not switch the other frames over for consistency.
- **The device frame is byte-reproducible too, but only because three things are removed from it**, each where it arises (measured 2026-09-25: three capture runs, identical bytes for both frames):
  - The status-bar clock and battery: `paintOutStatusBar` fills the band. Its `STATUS_BAR_HEIGHT_IN_PIXELS` (48) is measured on this AVD, and the harness refuses the capture rather than painting over the app if it goes stale.
  - The blinking caret: `captureDeviceScreenshot` hides it by itself (`obsidian-integration-testing` 19, `shouldFreezePage` on by default), and freezes transitions and animations for the capture with it.
  - Gboard's suggestion strip, which raced between its toolbar and word predictions that change from run to run: `raiseSoftKeyboard` (`obsidian-integration-testing` 17.2.0 and later) parks the caret at offset 0, so the strip is always the toolbar.

  If the frame starts churning again, diff two captures and find which of the three came back; do not accept the churn.
- **Raising the keyboard takes TWO things**, which is why both belong to `obsidian-integration-testing` rather than being copied in here. The AVD is built with a hardware keyboard attached, so Android suppresses the on-screen one entirely — `withSoftKeyboardEnabled` lifts that for the duration of a shot and restores the device exactly, including restoring a setting that had never been written, which takes a delete rather than a write. And a WebView will not ask for an IME on programmatic focus alone: `raiseSoftKeyboard` lands a real touch on the field and then proves geometrically that it lifted, because nothing in the page reports the keyboard — `innerHeight`, `visualViewport` and the modal container all keep their full height with it shown. A failure writes the device framebuffer and the device's own input-method state to `dist/screenshots/`, because a bare assertion failure here is unreadable.
- **A passing lift check is not the same as a good frame.** The check asks whether the FIELD moved clear of the bottom; it cannot tell you the keyboard covered the thing the shot is evidence for. So look at a switched frame, every time, rather than trusting the measurement alone.
- **The field it touches is read off the suite, not assumed.** The command palette renders `.prompt input`, which is not the `.prompt-input` a suggester renders.

### The command-palette frame's query

- **The palette shots type `Refresh Any View: Refresh`, not `Refresh`.** Every command of the plugin matches a bare `Refresh` the same way, through its `Refresh Any View:` prefix, and on a tie the palette ranks the shortest name first. So each new command with a short name (`Report a bug`, `Open demo vault`) took the top row of a frame captioned about refreshing. The verb after the prefix leaves only the refresh commands.
- **Both suites assert the rows the palette RENDERS and the highlighted one**, not the plugin's registered commands, so a new command that gets onto the frame fails the capture instead of shipping. A row's title is two spans, the plugin name and the command name, and the colon and space between them are drawn by CSS, so the probe joins the spans with a colon and a space to read the row as the frame shows it. Reading `textContent` alone gives `Refresh Any ViewRefresh active view`.

## Telling a return to Obsidian from a focus move inside it

`AutoRefreshEventComponent` uses the DOM `focus` and `blur` events only as a cue to look, and never as the answer. Measured in Obsidian 1.16.2: a click into an embedded web page (`<webview>`) blurs the main window and turns `document.hasFocus()` to `false`, while Obsidian is still the focused application. A move to a pop-out window or to Settings in its own window blurs the main window too. Electron's `BrowserWindow.getFocusedWindow()` stays set through all of them, so it decides on desktop.

Mobile has no Electron, and there `document.hidden` decides, with `visibilitychange` as the cue. Measured on Android 17 with no debugger attached: after the home button `document.hasFocus()` stays `true`, and the `focus` and `blur` that reach `window` are untrusted events that a script dispatches. On a return `focus` can come about 200 ms before the page is visible, so a check made on `focus` alone still sees it hidden. The notification shade hides nothing and fires nothing. The page's timers run for about 30 seconds in the background and then stop until the return, so a day change is noticed in the background or right after it. `src/auto-refresh-events.android.integration.test.ts` covers both with a real home button and a real change of the device's day. iOS was not measured.

A switch to another application from inside such a web page fires no event on any Obsidian window, so the 10-second day poll checks the focus as well.
