# herdr-app config

My personal config for Herdr (`herdr-app`). It explains how the config is set up, which mods it has, and the rules for changing them.

## Before you start

Read `~/.config/herdr-app/AGENTS.md` first. It is Herdr's built-in guide to the files, commands and mod API. This file only adds my own rules on top of it.

## Setup

This folder lives in `~/dotfiles/herdr/.config/herdr-app`. Stow links each file and mod folder into `~/.config/herdr-app` as a symlink.

Herdr watches `~/.config/herdr-app` for changes. It often does not see an edit made through a symlink. If a change does not show up, reload it by hand. Do not assume that a change is live.

## Mods

Each mod has one of two roles:

- **core**: provides functionality that other mods use. It has a public API, usually a `shared` state key. Each core mod has its own API section below.
- **shell**: provides functionality for the user. It has no public API for other mods.

> **IMPORTANT**: When you create a new mod or update an existing one, ALWAYS ask the user which role the mod has before you start. Do not guess. If the role changes, update the table below. If the mod is (or becomes) core, add or update its API section.

| Mod | Role | Uses | What it does |
|---|---|---|---|
| `worktrees` | core | | Runs worktree jobs through worktrunk (`wt`) and shows their progress in the sidebar. See [worktrees API](#worktrees). |
| `picker-base` | core | | The shared `Picker` view that every picker is built on. See [picker-base API](#picker-base). |
| `worktrees-picker` | shell | `picker-base`, `worktrees` | Lists the focused repo's worktrees to switch to, create or remove. |
| `github` | shell | `picker-base`, `worktrees` | Lists my open PRs and my review requests, to open in the browser or in a worktree. |
| `switcher` | shell | `picker-base` | Goes to a tab, space or agent, or starts new work. |
| `command-palette` | shell | `picker-base` | Runs any command by name, with fuzzy search. |
| `prefix` | shell | | tmux-style prefix: the next key runs its binding from `mods/prefix/keys.toml`. |
| `pane-bar` | shell | | The bar above the panes: the shown space's tabs and its agents. |
| `notifications` | shell | | Shows `notify(...)` messages framed like a focused pane. |

## Look

New or updated components must look like the ones that exist. Pickers, popups and notifications look like the panes in `layouts/custom.json` (Omarchy style).

- Build every picker on `picker-base` (see its API). It already draws the frame, rows and footer.
- Set `"frame": "none"` in the overlay in the mod's `mod.json`.
- Do not use rounded corners.
- Use colors from `theme()`. Do not hard-code new colors.

## Keys

Bind each pane or picker to a `ctrl-shift-<key>` key in `keys.json`. Read `keys.json` first, and use a key that is not in it.

## Core API

### worktrees

Do not run `wt` or `git worktree` from another mod. Add a job to the shared `worktrees.jobs` key. The `worktrees` mod runs `wt`, shows the progress in the sidebar, and opens the space. Mods cannot import each other, so shared state is the only way in. `github` and `worktrees-picker` use this API.

```js
const job = { op: "switch", folder: dir, target: `pr:${n}`, label: `repo#${n}` };
setShared("worktrees.jobs", { ...(shared("worktrees.jobs") ?? {}), [`${Date.now()}-${n}`]: job });
closeOverlay(props().overlay);
```

Each job is an entry in the `worktrees.jobs` object. Use a unique key, for example a timestamp and an id.

| Field | Value |
|---|---|
| `op` | `"switch"` or `"remove"` |
| `folder` | A checkout of the repo. Use `focused().cwd`. |
| `target` | A branch, `pr:N`, or a worktree path |
| `create`, `base` | `switch` only. Set `create: true` to make a new branch from `base`. |
| `focus` | `switch` only. Set `false` to open the space in the background. |
| `label` | The text that the sidebar shows |
| `argv`, `task`, `tab` | `switch` only. Start an agent (`argv`) in the worktree space with `task` as its first message, in a tab named `tab`. If the space is open, the agent starts in a new tab. |

What the mod does with a job:

- `switch` runs `wt switch <target>` in `folder` (with `--create [--base]` if `create` is set and the branch does not exist), then shows the worktree's space.
- `remove` closes the worktree's spaces, then runs `wt remove <target>`.
- While it runs, the mod adds `state` (`"running"`, `"done"` or `"failed"`) and `error` to the job, and drops finished jobs after a few seconds. Do not write these fields yourself.

Rules:

- Use a job only to create or remove a worktree. If the worktree exists, select its space. Do not add a job.
- Make sure that `folder` is in the correct repo before you add the job.
- Do not remove the `worktrees` block from `layouts/custom.json`. That block runs the jobs. Without it, jobs wait in the queue.
- If you need a new operation, add it to `mods/worktrees/main.js`. Then update this section.

### picker-base

The shared `Picker` view in `mods/picker-base/picker.js`. Herdr does not let a mod import files from another mod's folder, so each picker keeps a copy of this file as `./picker.js`.

- Edit only `mods/picker-base/picker.js`. Never edit a copy.
- After each change, run `mods/picker-base/sync`. It copies the file into every mod that has a `picker.js`. `sync --check` lists the copies that differ.
- To make a new picker, copy `picker.js` into the new mod, then run `sync` after each later change. Add the mod to `PICKERS` in `mods/picker-base/main.js`.
- Then run `herdr-app check` on every picker mod.

```js
import { div } from "gpui-kit";
import { Picker, badge } from "./picker.js";

export default class Things extends Picker {
  setup(props, cx) {
    this.heading = "Things";
  }
  load(cx) { /* fill this.list, set this.error or this.note, then cx.notify() */ }
  items() {
    return this.list.map((x) => ({ id: x.id, section: x.group, x }));
  }
  row({ x }, on, t) {
    return [div().flex_1().truncate().text_color(on ? t.foreground : t.muted).child(x.name), badge("new", t.accent)];
  }
  actions() {
    return [
      { key: "o", label: "open", run: (item) => item && this.open(item.x) },
      { key: "d", label: "delete", confirm: true, run: (item) => item && this.remove(item.x) },
    ];
  }
}
```

A subclass provides:

| Member | Value |
|---|---|
| `heading` | The title. Set it in `setup`. |
| `items()` | The rows: `[{ id, section?, ... }]`. `id` must be unique. A section title is drawn where `section` changes. |
| `row(item, on, t)` | The contents of a row, as an array of elements. `on` is true for the selected row. The picker draws the row itself. |
| `actions()` | `[{ key, label, run(item, cx), confirm? }]`. The first action is the main action (`enter`, a click, and `o` in list mode). `confirm: true` makes the user press the key two times. The footer lists the actions. |

A subclass may also provide:

| Member | Value |
|---|---|
| `setup(props, cx)` | Its own init. Set fields here, not in `init`. |
| `load(cx)` | Loads the items. Runs once at start and on `r`. |
| `status(t)` | An element beside the title. The default shows `this.error` in red, else a spinner while `this.loading`, else `this.note`. |
| `head(section, items, t)` | The contents of a section title. The default is the section in capitals and its row count. |
| `empty()` | The text when there are no rows. |
| `onQuery()` | Runs after the filter text changes. The default selects the first row. |
| `filter` | Placeholder text. If set, the picker shows a filter input and the text is in `this.query`. Keys then need `ctrl` (see the keys below). |
| `shown` | How many rows show before the list scrolls. Default: 10. |

Keys, drawn in the footer:

- List mode: `j`/`k`, `ctrl-n`/`ctrl-p` or the arrows move, `ctrl-d`/`ctrl-u` jump, `g`/`G` go to the first or last row, `o`/`enter` run the main action, `r` runs `load`, `q`/`esc` close. An action's key runs it first.
- Filter mode: typing filters. The arrows or `ctrl-n`/`ctrl-p` move, `enter` runs the main action, `esc` closes, and actions use `ctrl-<key>`.
- Give each action one letter. Set `confirm: true` on a destructive action, so the user presses its key two times (`d d`).

Helpers: `this.selected` (the selected item), `this.select(id)`, `this.close()`, `this.prompt(placeholder, submit, cx)` (asks for one line of text, for example a branch name). Exports: `Picker`, `frameColor(t)`, `badge(text, color)`, `SPINNER`.
