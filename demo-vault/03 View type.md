# View type

Every Obsidian view has a **view type**: `markdown` for a note, `canvas`, `graph`, `pdf`, or whatever name another plugin gave its own view. You need it when a setting asks which views to include or exclude, such as this plugin's auto-refresh lists in [02 Settings](<./02 Settings.md>), or when you write a snippet or a script that targets one kind of view.

## See it

Right-click a tab header (or open the tab's **More options** menu) and choose **Show view type**. A dialog shows the whole type, wrapped when it is long, with a copy button beside it. Click the type to select all of it. Press `Escape` or **Close** to dismiss it.

## Copy it

The `Refresh Any View: Copy active view type` command copies the type of the focused view and shows a notice naming what it copied. It is hidden from the Command Palette while no view is focused.

```codescript-toolkit-button
---
caption: Copy the view type of this note
---
require('/demoSetup.ts').copyActiveViewType(app);
```

Manual equivalent: run `Refresh Any View: Copy active view type` from the Command Palette (`Ctrl/Cmd + P`). This note is a `markdown` view, so that is what lands on the clipboard.
