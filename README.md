# Refresh Any View

[![Buy Me a Coffee](https://img.shields.io/badge/Buy%20Me%20a%20Coffee-ffdd00?logo=buy-me-a-coffee&logoColor=black)](https://www.buymeacoffee.com/mnaoumov) [![GitHub release](https://img.shields.io/github/v/release/mnaoumov/obsidian-refresh-any-view)](https://github.com/mnaoumov/obsidian-refresh-any-view/releases) [![Obsidian downloads](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Fobsidianmd%2Fobsidian-releases%2Fmaster%2Fcommunity-plugin-stats.json&query=%24%5B%27refresh-preview%27%5D.downloads&label=Obsidian%20downloads)](https://community.obsidian.md/plugins/refresh-preview) [![Minimum Obsidian version](https://img.shields.io/github/manifest-json/minAppVersion/mnaoumov/obsidian-refresh-any-view?label=Obsidian)](https://github.com/mnaoumov/obsidian-refresh-any-view/blob/main/manifest.json) [![Coverage: 100%](https://img.shields.io/badge/coverage-100%25-brightgreen)](https://github.com/mnaoumov/obsidian-refresh-any-view)

[Obsidian](https://obsidian.md/) renders a view once, when it opens. So a note showing a `Dataview` query, an embedded note, output from another plugin, or simply the current time keeps showing its *original* render — the content is stale and the only way to update it is to close the tab and open it again, losing your place.

This plugin re-renders any view **in place**, keeping your scroll position: from a toolbar button, from a command, or automatically on file change or on a timer.

<!-- markdownlint-disable MD033 -->

<a href="https://github.com/mnaoumov/obsidian-refresh-any-view/blob/HEAD/images/screenshots/screenshot-desktop-1.png"><img src="images/screenshots/screenshot-desktop-1.png" alt="Refresh this view, the visible ones, or every open tab" width="600"></a>

<details>
<summary>More screenshots</summary>

<div>
<a href="https://github.com/mnaoumov/obsidian-refresh-any-view/blob/HEAD/images/screenshots/screenshot-desktop-2.png"><img src="images/screenshots/screenshot-desktop-2.png" alt="And a refresh button in every view, top right" width="600"></a>
<a href="https://github.com/mnaoumov/obsidian-refresh-any-view/blob/HEAD/images/screenshots/screenshot-mobile-1.png"><img src="images/screenshots/screenshot-mobile-1.png" alt="Refresh this view, the visible ones, or every open tab" width="270"></a>
<a href="https://github.com/mnaoumov/obsidian-refresh-any-view/blob/HEAD/images/screenshots/screenshot-mobile-2.png"><img src="images/screenshots/screenshot-mobile-2.png" alt="And a refresh button in every view, top right" width="270"></a>
</div>

</details>

<!-- markdownlint-enable MD033 -->

## Demo vault

**The documentation is a demo vault.** Every feature has a note that explains what it does and why you would want it, and walks you through it.

**[Start reading here](<./demo-vault/00 Start.md>)** — it is plain markdown, so it works on `GitHub` with nothing installed.

A copy of the vault ships with every release. You can access it via any of the following:

1. Running the **`Refresh Any View`: Open demo vault** command, on desktop. The command is not available on mobile, so use the next option there.
2. Downloading `refresh-preview-demo-vault.zip` from the [Releases](https://github.com/mnaoumov/obsidian-refresh-any-view/releases). It unzips into a single `refresh-preview-demo-vault-<version>` folder.
3. Browsing its source in [`demo-vault/`](./demo-vault/README.md) in this repository.

## What it does

- **Refresh in place** — a toolbar button on every view, plus commands for the active view, every visible view, or every open view. Your scroll position survives. [01 Refresh a view](<./demo-vault/01 Refresh a view.md>)
- **Refresh automatically** — on file change, or on an interval, for content that should not wait for you to ask. A note can opt out with `auto-refresh: false` in its frontmatter, or opt in with `auto-refresh: true` when its view type is excluded. [02 Settings](<./demo-vault/02 Settings.md>)
- **Pause auto refresh** — one command, or a click on the status bar, pauses it while you type or read; the same again resumes it as configured and catches up at once. [02 Settings](<./demo-vault/02 Settings.md#pause-and-resume-auto-refresh>)
- **Show and copy a view's type** — **Show view type** in a tab's menu opens a dialog with the type and a copy button, and the `Refresh Any View: Copy active view type` command copies it straight away. [03 View type](<./demo-vault/03 View type.md>)

## See also

[My other Obsidian resources](https://mnaoumov.dev/obsidian/)

| Plugin | Features | How `Refresh Any View` differs |
| --- | --- | --- |
| [`Dataview Toggle`](https://community.obsidian.md/plugins/dataview-toggle) | Pauses/resumes `Dataview` refresh globally or per note; refreshes its blocks | Broader refresh scope: whole views, regardless of content provider |
| [`NaviNote`](https://github.com/FootPrintStudio/obsidian-navinote) | Unlisted; note navigation bar; Reading-view refresh button | Broader refresh scope: any view; visible/all views; file-change and timer refresh |
| [`Reload Current File`](https://community.obsidian.md/plugins/reload-current-file) | Polls the active note's file on disk and reloads its content when another program changed it, for network drives and sync folders that Obsidian misses | Re-renders views from what Obsidian already knows; does not poll the disk for missed outside changes |

Last searched for similar plugins on 2026-11-26.

## Installation

The plugin is available in [the official Community Plugins repository](https://community.obsidian.md/plugins/refresh-preview).

### Beta versions

To install the latest beta release of this plugin (regardless if it is available in [the official Community Plugins repository](https://community.obsidian.md) or not), follow these steps:

1. Ensure you have the [BRAT plugin](https://community.obsidian.md/plugins/obsidian42-brat) installed and enabled.
2. Click [Install via BRAT](https://intradeus.github.io/http-protocol-redirector?r=obsidian://brat?plugin=https://github.com/mnaoumov/obsidian-refresh-any-view).
3. An Obsidian pop-up window should appear. In the window, click the `Add plugin` button once and wait a few seconds for the plugin to install.

## Debugging

By default, debug messages for this plugin (id: `refresh-preview`) are hidden.

If you need to enable them refer to the [documentation](https://mnaoumov.dev/obsidian-lib/guides/debugging/).

## Rebranding

This plugin was formerly known as `Refresh Preview`.

The plugin was extended to refresh any view, not just the preview, so it got a new name.

However, for backward compatibility, the previous id `refresh-preview` is still used internally and you might find it

- in the plugin folder name;
- in the plugin URL;
- in the [Debugging](#debugging) section.

## Changelog

All notable changes to this project will be documented in the [CHANGELOG](./CHANGELOG.md).

## Contributing

Contributions are welcome — see [CONTRIBUTING](./CONTRIBUTING.md) to get set up.

## Support

<!-- markdownlint-disable MD033 -->

<a href="https://www.buymeacoffee.com/mnaoumov" target="_blank"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me A Coffee" height="60" width="217"></a>

<!-- markdownlint-enable MD033 -->

### Filing an issue (for AI agents and humans)

Open issues through the [issue forms](https://github.com/mnaoumov/obsidian-refresh-any-view/issues/new/choose), not as blank issues.

To report a bug from inside Obsidian, run the **`Refresh Any View`: Report a bug** command. It opens the bug form with the plugin version, the Obsidian version and your operating system already filled in.

Filing from the CLI or the API (`gh issue create --body`, or an AI agent filing for you) skips the form, and `gh issue create --template` cannot load an issue form. In that case, open the matching form in [`.github/ISSUE_TEMPLATE/`](https://github.com/mnaoumov/obsidian-refresh-any-view/tree/HEAD/.github/ISSUE_TEMPLATE), copy every field as a `### <label>` heading in the form's order, and fill in each one. Always state the plugin version, the Obsidian version and your operating system.

## License

© [Michael Naumov](https://github.com/mnaoumov/)
