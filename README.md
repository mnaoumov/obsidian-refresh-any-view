# Refresh Any View

[![Buy Me a Coffee](https://img.shields.io/badge/Buy%20Me%20a%20Coffee-ffdd00?logo=buy-me-a-coffee&logoColor=black)](https://www.buymeacoffee.com/mnaoumov) [![GitHub release](https://img.shields.io/github/v/release/mnaoumov/obsidian-refresh-any-view)](https://github.com/mnaoumov/obsidian-refresh-any-view/releases) [![Obsidian downloads](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Fobsidianmd%2Fobsidian-releases%2Fmaster%2Fcommunity-plugin-stats.json&query=%24%5B%27refresh-preview%27%5D.downloads&label=Obsidian%20downloads)](https://community.obsidian.md/plugins/refresh-preview) [![Minimum Obsidian version](https://img.shields.io/github/manifest-json/minAppVersion/mnaoumov/obsidian-refresh-any-view?label=Obsidian)](https://github.com/mnaoumov/obsidian-refresh-any-view/blob/main/manifest.json) [![Coverage: 100%](https://img.shields.io/badge/coverage-100%25-brightgreen)](https://github.com/mnaoumov/obsidian-refresh-any-view)

Re-renders any view in place, keeping your scroll position, so content that went stale updates without closing the tab.

> formerly known as `Refresh Preview`, see [Rebranding](#rebranding) section for more details

<!-- markdownlint-disable MD033 -->

<a href="https://github.com/mnaoumov/obsidian-refresh-any-view/blob/HEAD/images/films/refresh-view.mp4"><picture><source media="(prefers-reduced-motion: reduce)" srcset="https://raw.githubusercontent.com/mnaoumov/obsidian-refresh-any-view/HEAD/images/films/refresh-view.png"><img src="images/films/refresh-view.gif" alt="A dashboard block reads a count from another note; the count changes and the dashboard keeps its old render, until one click on Refresh view re-renders it in place" width="600"></picture></a>

<!-- markdownlint-enable MD033 -->

- A refresh button on every view, and commands for the active view, every visible view or every open view.
- Your scroll position survives the refresh.
- Automatic refresh on file change, on a timer, on a new day or when you return to Obsidian, with a per-note opt-out or opt-in property.
- One command or a status-bar click pauses auto refresh while you type or read.
- Shows and copies a view's type, for the include and exclude lists.

## Quick start

1. Install the plugin from [the official Community Plugins repository](https://community.obsidian.md/plugins/refresh-preview) and enable it.
2. Open a note whose content comes from elsewhere, such as a `Dataview` query or an embedded note, and click the refresh button at the top right of its view when it looks stale.
3. To refresh without asking, open the plugin's settings and set `Auto refresh mode`, or turn on `Should auto refresh on file change`.

The documentation is an interactive demo vault, with buttons that change the settings live. You can open it by:

1. [Browsing it online](https://mnaoumov.dev/obsidian-refresh-any-view/), with nothing installed.
2. Running the `Refresh Any View: Open demo vault` command, on desktop.
3. Downloading `refresh-preview-demo-vault.zip` from the [Releases](https://github.com/mnaoumov/obsidian-refresh-any-view/releases).

## Feature tour

### Refresh in place

Obsidian renders a view once, when it opens. So a note showing a `Dataview` query, an embedded note, output from another plugin or simply the current time keeps its original render, and the only way to update it is to close the tab and open it again, losing your place. The plugin adds a refresh button to every view and three commands: `Refresh Any View: Refresh active view`, `Refresh Any View: Refresh all visible views` and `Refresh Any View: Refresh all open views`.

<!-- markdownlint-disable MD033 -->

<a href="https://github.com/mnaoumov/obsidian-refresh-any-view/blob/HEAD/images/screenshots/screenshot-desktop-1.png"><img src="images/screenshots/screenshot-desktop-1.png" alt="Refresh this view, the visible ones, or every open tab" width="600"></a>

<!-- markdownlint-enable MD033 -->

More: [Refresh a view](https://mnaoumov.dev/obsidian-refresh-any-view/guides/refresh-a-view/)

### Refresh automatically

Content that should not wait for you can refresh on its own: on a timer, for the active, visible or open views, whenever a file changes, when a new day starts, or when you return to Obsidian from another application. The new-day refresh keeps a view filtered by today's date correct when Obsidian stays open overnight. A note opts out with `auto-refresh: false` in its properties, or opts in with `auto-refresh: true` when its view type is excluded.

More: [Settings](https://mnaoumov.dev/obsidian-refresh-any-view/guides/settings/)

### Pause auto refresh

Auto refresh can get in the way while you type or read. The `Refresh Any View: Pause or resume auto refresh` command, or a click on the status bar, pauses it without touching your settings. The same again resumes it as configured and refreshes once to catch up.

More: [Pause and resume auto refresh](https://mnaoumov.dev/obsidian-refresh-any-view/guides/settings/#pause-and-resume-auto-refresh)

### View type

The include and exclude lists name views by their type. **Show view type** in a tab's menu opens a dialog with the whole type and a copy button, and the `Refresh Any View: Copy active view type` command copies it straight away.

More: [View type](https://mnaoumov.dev/obsidian-refresh-any-view/guides/view-type/)

## Documentation

- [Documentation](https://mnaoumov.dev/obsidian-refresh-any-view/): the demo vault as a website, one guide per feature.
- [Settings](https://mnaoumov.dev/obsidian-refresh-any-view/guides/settings/): every option, with the setting key it is stored under.
- [Debugging](https://mnaoumov.dev/obsidian-lib/guides/debugging/): debug messages for this plugin (id: `refresh-preview`) are hidden by default.
- [Changelog](https://github.com/mnaoumov/obsidian-refresh-any-view/blob/HEAD/CHANGELOG.md)
- [Contributing](https://github.com/mnaoumov/obsidian-refresh-any-view/blob/HEAD/CONTRIBUTING.md)
- [Beta versions](https://github.com/mnaoumov/obsidian-refresh-any-view/releases): install the latest beta with [BRAT](https://community.obsidian.md/plugins/obsidian42-brat), by clicking [Install via BRAT](https://intradeus.github.io/http-protocol-redirector?r=obsidian://brat?plugin=https://github.com/mnaoumov/obsidian-refresh-any-view).

## See also

[My other Obsidian resources](https://mnaoumov.dev/obsidian/)

| Plugin | Features | How `Refresh Any View` differs |
| --- | --- | --- |
| [`Dataview Toggle`](https://community.obsidian.md/plugins/dataview-toggle) | Pauses/resumes `Dataview` refresh globally or per note; refreshes its blocks | Broader refresh scope: whole views, regardless of content provider |
| [`Reload Current File`](https://community.obsidian.md/plugins/reload-current-file) | Polls the active note's file on disk and reloads its content when another program changed it, for network drives and sync folders that Obsidian misses | Re-renders views from what Obsidian already knows; does not poll the disk for missed outside changes |

Last searched for similar plugins on 2026-11-26.

## Rebranding

This plugin was formerly known as `Refresh Preview`.

The plugin learned to refresh any view, not just the preview. That's why it got a new name.

However, for the backward compatibility, the previous id `refresh-preview` is still used internally, so your settings and hotkeys stay the same, and you might find it

- in plugin folder name;
- in plugin URL;
- in the [Debugging](https://mnaoumov.dev/obsidian-lib/guides/debugging/) entry under [Documentation](#documentation).

## Support

<!-- markdownlint-disable MD033 -->

<a href="https://www.buymeacoffee.com/mnaoumov" target="_blank"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me A Coffee" height="60" width="217"></a>

<!-- markdownlint-enable MD033 -->

### Filing an issue (for AI agents and humans)

Open issues through the [issue forms](https://github.com/mnaoumov/obsidian-refresh-any-view/issues/new/choose), not as blank issues.

To report a bug from inside Obsidian, run the `Refresh Any View: Report a bug` command. It opens the bug form with the plugin version, the Obsidian version and your operating system already filled in. `Refresh Any View: Request a feature` opens the feature request form with the plugin version filled in, and `Refresh Any View: Start a discussion` opens a new question in the repository's Discussions.

Filing from the CLI or the API (`gh issue create --body`, or an AI agent filing for you) skips the form, and `gh issue create --template` cannot load an issue form. In that case, open the matching form in [`.github/ISSUE_TEMPLATE/`](https://github.com/mnaoumov/obsidian-refresh-any-view/tree/HEAD/.github/ISSUE_TEMPLATE), copy every field as a `### <label>` heading in the form's order, and fill in each one. Always state the plugin version, the Obsidian version and your operating system.

## License

© [Michael Naumov](https://github.com/mnaoumov/)
