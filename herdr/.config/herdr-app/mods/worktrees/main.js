// Worktrees through worktrunk (`wt`), so its hooks run. Core mod: the sidebar block "worktrees"
// (layouts/custom.json) runs every job and shows its progress under the spaces list, growing
// the block only while there's something to show. The finder is the worktrees-picker mod.
//
// Other mods queue jobs through shared state (mods can't import each other):
//   setShared("worktrees.jobs", { ...(shared("worktrees.jobs") ?? {}), [id]: job })
//   { op: "switch", folder, target, create?, base?, focus?, label?, argv?, task?, tab? }: wt switch <target> in folder
//     (create: --create [--base] unless the branch exists), then shows the worktree's space (focus: false keeps the
//     shown one). argv starts an agent there with task as its first message, in a tab named tab (a new tab if the
//     space is already open).
//   { op: "remove", folder, target, label? }: closes the worktree's spaces, then wt remove <target>.
//   folder: any checkout of the repo; target: what wt takes (branch, pr:N, path); label: shown for target.
// The status block adds state ("running" | "done" | "failed") and error, and drops finished jobs.

import { View, div } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { exec, run, notify, shared, setShared, spaces, panes, home, theme } from "herdr";
const checking = () => false; // herdr no longer exports it

const KEY = "worktrees.jobs";
const ROW_H = 26;
const DONE_MS = 4000;
const SPINNER = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"];

const jobs = () => shared(KEY) ?? {};
// change null drops the job.
const patch = (id, change) => {
  const all = { ...jobs() };
  if (change === null) delete all[id];
  else if (all[id]) all[id] = { ...all[id], ...change };
  setShared(KEY, all);
};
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

async function wt(folder, args) {
  // stdin isn't a terminal, so a hook approval prompt fails instead of hanging.
  const r = await exec("wt", [...args, "--format=json"], { cwd: folder, timeout: 600_000 });
  if (r.code !== 0) {
    const err = r.stderr.trim() || `wt exited with ${r.code}`;
    const hint = /approv/i.test(err) ? `\nRun \`wt ${args.join(" ")}\` in ${tilde(folder)} once to approve its hooks.` : "";
    throw new Error(err + hint);
  }
  try {
    return JSON.parse(r.stdout);
  } catch {
    return {};
  }
}

const verb = (j) => (j.op === "remove" ? "removing" : j.create ? "creating" : "switching to");
const doneText = (j) => (j.op === "remove" ? "removed" : "ready");

// Runs jobs one at a time (they share the repo's git locks).
export default class Worktrees extends View {
  init(_props, cx) {
    this.pumping = false;
    this.height = null;
    if (checking()) return;
    // A restart interrupted whatever was running; finished ones are old news.
    for (const [id, j] of Object.entries(jobs())) {
      if (j.state === "running") patch(id, { state: "failed", error: "Interrupted: Herdr restarted" });
      else if (j.state === "done") patch(id, null);
    }
    cx.spawn(async (cx) => this.pump(cx));
  }

  async pump(cx) {
    if (this.pumping) return;
    this.pumping = true;
    for (;;) {
      const next = Object.entries(jobs()).find(([, j]) => !j.state);
      if (!next) break;
      const [id, job] = next;
      // repo: the main checkout, so the finder knows its jobs.
      patch(id, { state: "running", repo: (await repoOf(job.folder).catch(() => null))?.main ?? job.folder });
      try {
        const path = job.op === "remove" ? await this.remove(job) : await this.switch(job);
        patch(id, { state: "done", path });
        cx.timer.after(DONE_MS, () => patch(id, null));
      } catch (e) {
        const error = String(e?.message ?? e);
        patch(id, { state: "failed", error });
        notify({ title: `Worktree ${job.label ?? job.target} failed`, body: error, level: "error" });
      }
    }
    this.pumping = false;
  }

  async switch(job) {
    // An existing branch (local or on a remote) is checked out rather than created.
    const exists = job.create && (await git(job.folder, ["for-each-ref", "--count=1", `refs/heads/${job.target}`, `refs/remotes/*/${job.target}`])).out;
    const create = job.create && !exists;
    const target = create ? ["--create", job.target, ...(job.base ? ["--base", job.base] : [])] : [job.target];
    const { path } = await wt(job.folder, ["switch", ...target, "--no-cd"]);
    if (!path) throw new Error("worktrunk returned no worktree path");
    const agent = job.argv?.length ? { argv: job.argv, task: job.task, tab: job.tab } : null;
    this.show(path, job.focus ?? true, await this.paths(path), agent);
    return path;
  }

  async remove(job) {
    const repo = await repoOf(job.folder);
    if (!repo) throw new Error(`${tilde(job.folder)} is not in a git repository`);
    const all = await checkouts(repo.main);
    const c = all.find((c) => c.path === job.target || c.branch === job.target);
    if (!c) throw new Error(`No worktree for ${job.target}`);
    if (c.main) throw new Error("That's the repository's main checkout");
    // Check before closing its spaces: wt refuses a dirty worktree anyway.
    const status = await git(c.path, ["--no-optional-locks", "status", "--porcelain"]);
    if (status.out) throw new Error(`${c.branch ?? tilde(c.path)} has uncommitted changes`);
    for (const s of spacesAt(c.path, all.map((c) => c.path))) run("space.close", { id: s.id, confirmed: true });
    await wt(repo.main, ["remove", c.branch ?? c.path, "--foreground"]);
    return c.path;
  }

  async paths(path) {
    const repo = await repoOf(path);
    return repo ? (await checkouts(repo.main)).map((c) => c.path) : [path];
  }

  // Selects the checkout's space, else opens one. Unnamed, so the spaces list nests it under its repo.
  // agent {argv, task, tab}: starts it there, in a new tab if the space is already open.
  show(path, focus, all, agent = null) {
    const s = spacesAt(path, all)[0];
    if (s && agent) run("tab.new", { space: s.id, folder: path, name: agent.tab, argv: agent.argv, task: agent.task, focus });
    else if (s && focus) run("space.select", { id: s.id });
    else if (!s) run("space.new", { folder: path, focus, ...(agent && { tab: agent.tab, argv: agent.argv, task: agent.task }) });
  }

  render(cx) {
    const t = theme();
    const list = Object.entries(jobs());
    if (!checking()) {
      if (!this.pumping && list.some(([, j]) => !j.state)) cx.spawn(async (cx) => this.pump(cx));
      const height = list.length ? list.length * ROW_H + 8 : 0;
      if (height !== this.height) {
        this.height = height;
        cx.spawn(async () => run("layout.resize", { id: "worktrees", px: height }));
      }
    }
    const row = ([id, j]) => {
      const name = j.label ?? j.target;
      const [icon, color, text] =
        j.state === "failed"
          ? [div().child("✗"), t.ansi1, `${name}: ${j.error?.split("\n")[0] ?? "failed"}`]
          : j.state === "done"
            ? [div().child("✓"), t.ansi2, `${name} ${doneText(j)}`]
            : [j.state ? div().frames(SPINNER, 90) : div().child("·"), t.accent, `${verb(j)} ${name}`];
      return h_flex()
        .id(`job-${id}`)
        .h(ROW_H)
        .flex_none()
        .px(12)
        .gap(8)
        .items_center()
        .text_size(12)
        .cursor_pointer()
        .hover((s) => s.bg(t.hover))
        // A failed job stays until clicked; a done switch goes to its space.
        .on_click(() => {
          if (j.state === "failed") patch(id, null);
          else if (j.state === "done" && j.op === "switch") this.show(j.path, true, [j.path]);
        })
        .child(div().w(12).flex_none().text_color(color).child(icon))
        .child(div().flex_1().min_w(0).truncate().text_color(j.state === "failed" ? t.ansi1 : t.muted).child(text));
    };
    return v_flex().id("worktrees-status").size_full().py(4).overflow_hidden().children(list.map(row));
  }
}
