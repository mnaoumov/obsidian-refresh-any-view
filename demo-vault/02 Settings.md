# Settings

Open **Settings -> Community plugins -> `Refresh Any View`** to configure automatic refreshing. Each option below lists the setting key stored in the plugin's `data.json`.

## Refresh quality

- `shouldUseQuickMarkdownViewRefresh`
  - use a fast in-place re-render for Markdown views instead of fully rebuilding the view. Quicker, with less flicker; turn it off if a view does not refresh cleanly.

Two of them are worth trying rather than reading. Both buttons apply live - the plugin's own settings component saves them, so there is no reload and no lost state:

```codescript-toolkit-button
---
caption: Also refresh a file's views when the file changes on disk
---
await require('/demoSetup.ts').changeSettings(app, { shouldAutoRefreshOnFileChange: true });
```

Manual equivalent: turn on **Should auto refresh on file change** below.

```codescript-toolkit-button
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
- `shouldAutoRefreshOnDayChange`
  - refresh once when the local calendar day changes, also when Obsidian wakes up or regains focus after midnight. Turn it on for a view that depends on today's date, such as a `Bases` view filtered by `today()`, if you leave Obsidian open overnight.
- `shouldAutoRefreshOnWindowFocus`
  - refresh when you return to Obsidian from another application. Switching tabs, or moving between Obsidian's own windows, does not count.
- `shouldAutoRefreshMarkdownViewInSourceMode`
  - include Markdown views that are in source/editing mode in auto refresh (off by default so typing is not disturbed).

The day change and the window focus work with or without the timer. When `autoRefreshMode` is set, they refresh the views it names. When it is `Off`, the day change refreshes every open view, and the window focus every visible one.

```codescript-toolkit-button
---
caption: Refresh on a new day and when you return to Obsidian
---
await require('/demoSetup.ts').changeSettings(app, { shouldAutoRefreshOnDayChange: true, shouldAutoRefreshOnWindowFocus: true });
```

Manual equivalent: turn on **Should auto refresh on day change** and **Should auto refresh on window focus**. To see the second one, switch to another application and back.

```codescript-toolkit-button
---
caption: Turn both off again
---
await require('/demoSetup.ts').changeSettings(app, { shouldAutoRefreshOnDayChange: false, shouldAutoRefreshOnWindowFocus: false });
```

Manual equivalent: turn both settings off again.

## Pause and resume auto refresh

Auto refresh can get in the way while you type or read. Instead of changing the settings and changing them back, pause it: run the `Refresh Any View: Pause or resume auto refresh` command, or click the **Auto refresh: on** item in the status bar (desktop only). The status bar then says **Auto refresh: paused**, and nothing refreshes by itself: not on the timer, a file change, a new day or a return to Obsidian.

Run the same command, or click the status bar again, to resume. Your settings were never touched, so auto refresh works exactly as configured again, and it refreshes once straight away to catch up on whatever changed while it was paused. The pause lasts until you resume it or restart Obsidian.

The command and the status-bar item appear only while some auto refresh is turned on (`autoRefreshMode` is not `Off`, or one of the `shouldAutoRefreshOn...` settings is on), or while auto refresh is paused.

```codescript-toolkit-button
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
  - the note property (the YAML frontmatter at the top of the note) a single note uses to override the lists above (default `auto-refresh`). `auto-refresh: false` keeps that note out of every auto refresh; `auto-refresh: true` auto-refreshes it even when its view type is excluded. Leave the setting empty to ignore the property.

## Deferred views

- `shouldLoadDeferredViewsOnStart`
  - load views that Obsidian has deferred (not yet rendered) when the plugin starts.
- `shouldLoadDeferredViewsOnAutoRefresh`
  - also load deferred views as part of each auto refresh.
