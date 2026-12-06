// A finder of the focused folder's repo worktrees (mod.open:worktrees-picker, keys.json).
// Switching to one is immediate; creating (n) and removing (d twice) are jobs for the
// worktrees core mod (its API: the shared "worktrees.jobs" key, see AGENTS.local.md).
// Built on picker-base (./picker.js, a synced copy: edit mods/picker-base/picker.js instead).
// Keys: the picker's, plus o/enter switch, n new, d d remove.

import { div } from "gpui-kit";
import { exec, run, shared, setShared, spaces, panes, focused, layout, home } from "herdr";
import { Picker, SPINNER, badge } from "./picker.js";
const checking = () => false; // herdr no longer exports it

const KEY = "worktrees.jobs";
const jobs = () => shared(KEY) ?? {};
const queue = (job) => setShared(KEY, { ...jobs(), [`${Date.now()}-${Math.random().toString(36).slice(2, 8)}`]: job });

// Whether the shown layout has the worktrees block that runs jobs.
function hasRunner(node = layout()) {
  if (!node || typeof node !== "object") return false;
  if (node.content?.mod === "worktrees") return true;
  return (node.children ?? []).some((c) => hasRunner(c));
}

const tilde = (p) => (p.startsWith(home()) ? `~${p.slice(home().length)}` : p);
const inside = (p, dir) => p === dir || p.startsWith(dir + "/");

async function git(cwd, args) {
  const r = await exec("git", args, { cwd, timeout: 30_000 });
  return { ok: r.code === 0, out: r.stdout.trim(), err: (r.stderr || r.stdout).trim() };
}

// The repo a folder belongs to: { top, main } (main: the main checkout). null outside git.
async function repoOf(folder) {
  const top = await git(folder, ["rev-parse", "--show-toplevel"]);
  const common = await git(folder, ["rev-parse", "--path-format=absolute", "--git-common-dir"]);
  if (!top.ok || !common.ok) return null;
  return { top: top.out, main: common.out.replace(/\/\.git$/, "") };
}

// The repo's checkouts, the main one first: { path, branch, main }.
async function checkouts(main) {
  const r = await git(main, ["worktree", "list", "--porcelain"]);
  if (!r.ok) throw new Error(r.err || "git worktree list failed");
  const out = [];
  for (const block of r.out.split(/\n\n+/)) {
    const lines = block.split("\n");
    const path = lines.find((l) => l.startsWith("worktree "))?.slice(9);
    if (!path || lines.some((l) => l === "bare" || l.startsWith("prunable"))) continue;
    const branch = lines.find((l) => l.startsWith("branch "))?.slice(7).replace(/^refs\/heads\//, "") ?? null;
    out.push({ path, branch, main: out.length === 0 });
  }
  return out;
}

// Where a space is now: its first terminal's live folder, else where it was made.
function place(s) {
  const tabs = new Set((s.tabs ?? []).map((t) => t.id));
  return panes().find((p) => tabs.has(p.tab) && p.cwd)?.cwd || s.folder || null;
}

// The local spaces showing a checkout (not one of the other checkouts nested in it).
function spacesAt(path, all) {
  return spaces().filter((s) => {
    const at = !s.machine && place(s);
    return at && inside(at, path) && !all.some((c) => c !== path && c.length > path.length && inside(at, c));
  });
}

function focusedFolder() {
  const f = focused();
  const s = spaces().find((s) => s.id === f?.space);
  return f?.cwd || (s && place(s)) || null;
}

export default class WorktreesPicker extends Picker {
  setup() {
    this.heading = "Worktrees";
    this.shown = 14;
    this.repo = undefined; // undefined: looking, null: not in git
    this.list = [];
    this.running = new Set(); // this repo's running jobs, to reload once one finishes
  }

  load(cx) {
    if (checking()) return;
    cx.spawn(async (cx) => {
      try {
        const dir = focusedFolder();
        if (!dir) throw new Error("No focused terminal folder");
        this.repo = await repoOf(dir);
        if (!this.repo) throw new Error(`${tilde(dir)} is not in a git repository`);
        this.list = await checkouts(this.repo.main);
        this.note = tilde(this.repo.main);
        this.error = null;
      } catch (e) {
        this.error = String(e?.message ?? e);
      }
      cx.notify();
    });
  }

  items() {
    return this.list.map((c) => ({ id: c.path, c }));
  }

  empty() {
    return this.repo === undefined && !this.error ? "…" : "No worktrees";
  }

  // This repo's job for a checkout, if any.
  jobOf(c) {
    return Object.values(jobs()).find((j) => j.repo === this.repo?.main && (j.target === c.branch || j.target === c.path));
  }

  row({ c }, on, t) {
    const job = this.jobOf(c);
    const open = spacesAt(c.path, this.list.map((c) => c.path)).length > 0;
    const busy = job && job.state !== "failed" && job.state !== "done";
    return [
      div().flex_none().max_w(260).truncate().text_color(on ? t.foreground : t.muted).child(c.branch ?? "detached"),
      div().flex_1().min_w(0).truncate().text_size(12).text_color(t.dim).child(tilde(c.path)),
      ...(busy ? [div().flex_none().text_size(12).text_color(t.accent).frames(SPINNER.map((f) => `${f} ${job.op === "remove" ? "removing" : "updating"}`), 90)] : []),
      ...(c.path === this.repo?.top ? [badge("here", t.accent)] : open ? [badge("open", t.dim)] : []),
      ...(c.main ? [badge("main", t.dim)] : []),
    ];
  }

  actions() {
    return [
      { key: "o", label: "switch", run: (item) => item && this.switchTo(item.c) },
      { key: "n", label: "new", run: (_item, cx) => this.repo && this.prompt("new branch name", (branch) => this.create(branch), cx) },
      { key: "d", label: "remove", confirm: true, run: (item) => item && this.removeAt(item.c) },
    ];
  }

  enqueue(job) {
    if (!hasRunner()) {
      this.error = "This layout has no worktrees block to run jobs";
      return false;
    }
    queue({ ...job, folder: this.repo.main });
    return true;
  }

  // The worktree exists: no wt needed, only its space. Selects it, else opens one
  // (unnamed, so the spaces list nests it under its repo).
  switchTo(c) {
    this.close();
    const s = spacesAt(c.path, this.list.map((c) => c.path))[0];
    if (s) run("space.select", { id: s.id });
    else run("space.new", { folder: c.path, focus: true });
  }

  create(branch) {
    if (this.enqueue({ op: "switch", create: true, target: branch, label: branch })) this.close();
  }

  removeAt(c) {
    if (c.main) this.error = "That's the repository's main checkout";
    else this.enqueue({ op: "remove", target: c.branch ?? c.path, label: c.branch ?? tilde(c.path) });
  }

  render(cx) {
    // Reload once one of this repo's jobs finishes (a removed worktree goes from the list).
    const running = new Set(Object.entries(jobs()).filter(([, j]) => j.repo === this.repo?.main && j.state === "running").map(([id]) => id));
    const finished = [...this.running].some((id) => !running.has(id));
    this.running = running;
    if (finished) this.load(cx);
    return super.render(cx);
  }
}
