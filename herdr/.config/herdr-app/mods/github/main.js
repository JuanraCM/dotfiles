// GitHub work: my open PRs and the PRs where my review is directly requested.
// One `gh api graphql` call feeds both lists (gh handles auth). Opened with ctrl-shift-g (keys.json).
// Built on picker-base (./picker.js, a synced copy: edit mods/picker-base/picker.js instead).
// Keys: the picker's, plus o/enter open in browser, w worktree (worktrunk).

import { div } from "gpui-kit";
import { exec, notify, shared, setShared, spaces, focused } from "herdr";
import { Picker, SPINNER, badge } from "./picker.js";
const checking = () => false; // herdr no longer exports it

const QUERY = `
fragment pr on PullRequest {
  number title url isDraft
  repository { nameWithOwner }
  author { login }
  commits(last: 1) { nodes { commit { statusCheckRollup { state } } } }
}
query {
  mine: search(query: "is:pr is:open archived:false author:@me sort:updated-desc", type: ISSUE, first: 50) { nodes { ...pr } }
  reviews: search(query: "is:pr is:open archived:false user-review-requested:@me sort:updated-desc", type: ISSUE, first: 50) { nodes { ...pr } }
}`;

const REFRESH_MS = 120_000;
const MINE = "My pull requests";
const REVIEWS = "Review requests";

// statusCheckRollup.state -> [glyph, label, theme color]
const CI = {
  SUCCESS: ["✓", "passed", "ansi2"],
  FAILURE: ["✗", "failed", "ansi1"],
  ERROR: ["✗", "failed", "ansi1"],
  PENDING: [null, "running", "ansi3"],
  EXPECTED: [null, "running", "ansi3"],
};

const ciOf = (pr) => CI[pr.commits.nodes[0]?.commit.statusCheckRollup?.state] ?? ["·", "no checks", "dim"];

// owner/repo of each remote of the git repo at dir (none outside a repo).
async function remotes(dir) {
  const r = await exec("git", ["remote", "-v"], { cwd: dir, timeout: 10_000 });
  if (r.code !== 0) return [];
  return r.stdout
    .split("\n")
    .map((l) => l.split(/\s+/)[1]?.replace(/\.git$/, "").match(/[:/]([^/:]+\/[^/]+)$/)?.[1].toLowerCase())
    .filter(Boolean);
}

export default class GitHub extends Picker {
  setup(_props, cx) {
    this.heading = "GitHub";
    this.shown = 16;
    this.mine = [];
    this.reviews = [];
    this.updated = null;
    this.checkingRepo = false;
    if (!checking()) cx.timer.every(REFRESH_MS, (cx) => this.load(cx));
  }

  load(cx) {
    if (this.loading || checking()) return;
    this.loading = true;
    cx.notify();
    cx.spawn(async (cx) => {
      try {
        const r = await exec("gh", ["api", "graphql", "-f", `query=${QUERY}`]);
        if (r.code !== 0) throw new Error(r.stderr.trim() || `gh exited with ${r.code}`);
        const { data } = JSON.parse(r.stdout);
        this.mine = data.mine.nodes;
        this.reviews = data.reviews.nodes;
        this.error = null;
        this.updated = new Date();
        this.note = `updated ${this.updated.toTimeString().slice(0, 5)}`;
      } catch (e) {
        this.error = String(e?.message ?? e);
      }
      this.loading = false;
      cx.notify();
    });
  }

  items() {
    return [
      ...this.mine.map((pr) => ({ id: `m-${pr.url}`, section: MINE, pr })),
      ...this.reviews.map((pr) => ({ id: `r-${pr.url}`, section: REVIEWS, pr })),
    ];
  }

  empty() {
    return this.updated ? "No open pull requests" : "…";
  }

  row({ pr, section }, on, t) {
    const [glyph, ci, ciColor] = ciOf(pr);
    return [
      glyph
        ? div().w(14).flex_none().text_color(t[ciColor]).child(glyph)
        : div().w(14).flex_none().text_color(t[ciColor]).frames(SPINNER, 90),
      div().flex_none().text_color(t.dim).child(`${pr.repository.nameWithOwner.split("/")[1]}#${pr.number}`),
      div().flex_1().min_w(0).truncate().text_color(on ? t.foreground : t.muted).child(pr.title),
      ...(section === REVIEWS ? [div().flex_none().text_size(12).text_color(t.dim).child(`@${pr.author?.login ?? "ghost"}`)] : []),
      pr.isDraft ? badge("draft", t.dim) : badge("ready", t.accent),
      div().w(64).flex_none().text_size(12).text_color(t[ciColor]).child(ci),
    ];
  }

  actions() {
    return [
      { key: "o", label: "open", run: (item) => item && exec("open", [item.pr.url]) },
      { key: "w", label: "worktree", run: (item, cx) => this.worktree(item?.pr, cx) },
    ];
  }

  // Queues the PR's worktree on the worktrees mod, which runs worktrunk (so its hooks run), shows
  // progress in the sidebar and opens it as a space. Runs in the focused terminal's folder, which
  // must be a checkout of the PR's repo.
  worktree(pr, cx) {
    if (!pr || this.checkingRepo) return;
    const repo = pr.repository.nameWithOwner;
    const label = `${repo.split("/")[1]}#${pr.number}`;
    this.checkingRepo = true;
    cx.spawn(async (cx) => {
      try {
        const f = focused();
        const dir = f?.cwd || spaces().find((s) => s.id === f?.space)?.folder;
        if (!dir) throw new Error("No focused terminal folder");
        if (!(await remotes(dir)).includes(repo.toLowerCase())) throw new Error(`${dir} is not a checkout of ${repo}`);
        const job = { op: "switch", folder: dir, target: `pr:${pr.number}`, label };
        setShared("worktrees.jobs", { ...(shared("worktrees.jobs") ?? {}), [`${Date.now()}-${pr.number}`]: job });
        this.close();
      } catch (e) {
        notify({ title: `Worktree for ${label} failed`, body: String(e?.message ?? e), level: "error" });
      }
      this.checkingRepo = false;
      cx.notify();
    });
  }
}
