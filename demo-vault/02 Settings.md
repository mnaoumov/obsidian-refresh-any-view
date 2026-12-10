# Settings

Open **Settings -> Community plugins -> `Refresh Any View`** to configure automatic refreshing. Each option below lists the setting key stored in the plugin's `data.json`.

## Refresh quality

- `shouldUseQuickMarkdownViewRefresh`
  - use a fast in-place re-render for Markdown views instead of fully rebuilding the view. Quicker, with less flicker; turn it off if a view does not refresh cleanly.

Two of them are worth trying rather than reading. Both buttons apply live - the plugin's own settings component saves them, so there is no reload and no lost state:

```code-button
---
caption: Also refresh a file's views when the file changes on disk
---
await require('/demoSetup.ts').changeSettings(app, { shouldAutoRefreshOnFileChange: true });
```

Manual equivalent: turn on **Should auto refresh on file change** below.

```code-button
---
caption: Restore both auto-refresh defaults
---
await require('/demoSetup.ts').changeSettings(app, { autoRefreshMode: 'Off', shouldAutoRefreshOnFileChange: false });
```

Manual equivalent: turn **Should auto refresh on file change** off again and set **Auto refresh mode** back to `Off`.

## Auto refresh

- `autoRefreshMode`
  - when to refresh automatically: `Off`, `ActiveView`, `AllVisibleViews`, or `AllOpenViews`.
- `autoRefreshIntervalInSeconds`
  - how often the timer fires while `autoRefreshMode` is not `Off` (a short interval may cause UI flickering).
- `shouldAutoRefreshOnFileChange`
  - also refresh a file's views whenever that file changes on disk.
- `shouldAutoRefreshMarkdownViewInSourceMode`
  - include Markdown views that are in source/editing mode in auto refresh (off by default so typing is not disturbed).

## Pause and resume auto refresh

Auto refresh can get in the way while you type or read. Instead of changing the settings and changing them back, pause it: run the `Refresh Any View: Pause or resume auto refresh` command, or click the **Auto refresh: on** item in the status bar (desktop only). The status bar then says **Auto refresh: paused**, and neither the timer nor a file change refreshes anything.

Run the same command, or click the status bar again, to resume. Your settings were never touched, so auto refresh works exactly as configured again, and it refreshes once straight away to catch up on whatever changed while it was paused. The pause lasts until you resume it or restart Obsidian.

The command and the status-bar item appear only while `autoRefreshMode` is not `Off` or `shouldAutoRefreshOnFileChange` is on, or while auto refresh is paused.

```code-button
---
caption: Pause or resume auto refresh
---
require('/demoSetup.ts').toggleAutoRefreshPause(app);
```

Manual equivalent: `Refresh Any View: Pause or resume auto refresh` in the Command Palette. Turn on one of the auto refresh settings above first, or there is nothing to pause.

## Which views to auto refresh

- `includeViewTypesForAutoRefresh`
  - if non-empty, only these view types are auto-refreshed.
- `excludeViewTypesForAutoRefresh`
  - view types to never auto-refresh.
- `autoRefreshFrontmatterPropertyName`
  - the note property (the YAML frontmatter at the top of the note) a single note uses to override the lists above (default `auto-refresh`). `auto-refresh: false` keeps that note out of timer and file-change refresh; `auto-refresh: true` auto-refreshes it even when its view type is excluded. Leave the setting empty to ignore the property.

## Deferred views

- `shouldLoadDeferredViewsOnStart`
  - load views that Obsidian has deferred (not yet rendered) when the plugin starts.
- `shouldLoadDeferredViewsOnAutoRefresh`
  - also load deferred views as part of each auto refresh.
