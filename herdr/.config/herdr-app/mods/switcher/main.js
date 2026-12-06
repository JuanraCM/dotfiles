// A copy of the shipped picker, built on picker-base (./picker.js, a synced copy:
// edit mods/picker-base/picker.js instead). Go to a tab. Drops from the Terminals layout's space chip (popup, at: "top"). Spaces with
// something that needs you come first, quiet spaces (no agent running)
// fold into "earlier". Type to filter, ↑/↓ (or ctrl-n/p) and Enter to go, ctrl-d to close
// a tab, Esc to leave. Last rows: new work (a tab here, a space on this
// computer or on each connected machine).

import { div, svg } from "gpui-kit";
import { h_flex } from "gpui-base";
import { agents, spaces, terminals, run, hc, shared, setShared } from "herdr";
import { Picker } from "./picker.js";

const MARK = { ansi6: "#22a99a", ansi3: "#e3814f", ansi4: "#5b8def", ansi5: "#8b7cf6", ansi2: "#3fae6a", ansi1: "#d9649a" };

// Space colors, kept by space id in shared "space.colors": a theme
// color name ("ansi6") or a picked #rrggbb. A space seen without one gets
// the theme color fewest spaces use, once; every mod does the same in the
// same order, so they agree, and adding or renaming spaces moves nothing.
const PROJECT_COLORS = ["ansi6", "ansi3", "ansi4", "ansi5", "ansi2", "ansi1"];
function spaceColors() {
  const ids = new Set(spaces().map((p) => p.id));
  const kept = Object.fromEntries(Object.entries(shared("space.colors") ?? {}).filter(([id]) => ids.has(id)));
  let changed = Object.keys(kept).length !== Object.keys(shared("space.colors") ?? {}).length;
  for (const p of spaces()) {
    if (kept[p.id] || p.name === "~") continue;
    const uses = (c) => Object.values(kept).filter((v) => v === c).length;
    kept[p.id] = PROJECT_COLORS.reduce((best, c) => (uses(c) < uses(best) ? c : best));
    changed = true;
  }
  if (changed) setShared("space.colors", kept);
  return kept;
}
function spaceColor(t, p) {
  if (p.name === "~") return t.dim;
  const c = spaceColors()[p.id] ?? PROJECT_COLORS[0];
  return c.startsWith("#") ? c : (MARK[c] ?? t[c]);
}

export default class Switcher extends Picker {
  setup(_props, cx) {
    this.heading = "Go to…";
    this.filter = "Go to a tab, space or agent…";
    this.showEarlier = false;
    this.machines = [];
    // Opens on where you are.
    const here = this.items().find((r) => r.kind === "ctx" && r.w.active && r.ctx.active);
    if (here) this.select(here.id);
    cx.spawn(async (cx) => {
      try {
        const r = await hc(["machine", "ls", "--json"]);
        if (r.code === 0) this.machines = (JSON.parse(r.stdout).machines ?? []).filter((m) => m.state === "connected" && !m.temporary).map((m) => m.name);
      } catch {}
      cx.notify();
    });
  }

  // Filtering selects the first matching tab.
  onQuery() {
    this.at = Math.max(0, this.items().findIndex((r) => r.kind === "ctx"));
  }

  items() {
    const f = this.query.toLowerCase();
    const all = agents();
    const live = terminals().filter((x) => x.state === "live");
    const teamOf = (addrs) => {
      let n = 0;
      const walk = (a) => live.filter((x) => x.parent === a).forEach((k) => (n++, walk(k.address)));
      addrs.forEach(walk);
      return n;
    };
    const groups = spaces().map((w) => {
      const ctxs = w.tabs
        .map((ctx) => {
          const mine = all.filter((a) => a.tab === ctx.id);
          return { w, ctx, mine, team: teamOf(mine.map((a) => a.address)) };
        })
        .filter((c) => !f || [w.name, c.ctx.name, ...c.mine.map((a) => a.program?.name ?? "")].join(" ").toLowerCase().includes(f));
      return { w, ctxs };
    });
    const busy = groups.filter((p) => p.w.status && p.ctxs.length);
    const quiet = groups.filter((p) => !p.w.status && p.ctxs.length);
    busy.sort((a, b) => (b.w.status === "blocked") - (a.w.status === "blocked"));
    const out = [];
    const add = (p) => p.ctxs.forEach((c) => out.push({ id: c.ctx.id, kind: "ctx", section: p.w.id, ...c }));
    busy.forEach(add);
    if (quiet.length) {
      out.push({ id: "earlier", kind: "earlier", count: quiet.length });
      if (this.showEarlier || f) quiet.forEach(add);
    }
    out.push({ id: "new", kind: "new" });
    out.push({ id: "space-here", kind: "space", machine: null });
    for (const m of this.machines) out.push({ id: `space-${m}`, kind: "space", machine: m });
    return out;
  }

  head(_section, [first], t) {
    const w = first.w;
    return [
      h_flex().size(18).bg(spaceColor(t, w)).items_center().justify_center().text_size(10.5).font_bold().text_color("#ffffff").child([...w.name][0]?.toUpperCase() ?? "?"),
      div().child(w.name),
    ];
  }

  actions() {
    return [
      { key: "enter", label: "go", run: (r) => this.go(r) },
      { key: "ctrl-d", label: "close tab", run: (r) => r?.kind === "ctx" && (this.close(), run("tab.close", { id: r.ctx.id })) },
    ];
  }

  go(r) {
    if (!r) return;
    if (r.kind === "earlier") {
      this.showEarlier = !this.showEarlier;
      return;
    }
    this.close();
    if (r.kind === "ctx") run("tab.select", { id: r.ctx.id });
    else if (r.kind === "new") run("tab.new");
    else if (r.kind === "space") run("space.new", { machine: r.machine ?? "" });
  }

  glyph(t, st) {
    if (st === "working") return svg("mods/workspace-chrome/spinner.svg").size(12).flex_none().text_color(t.working).spin(900);
    return div().w(12).flex_none().text_color(t[st] ?? t.dim).child(st === "idle" ? "○" : st ? "●" : "·");
  }

  row(r, on, t) {
    if (r.kind === "earlier") {
      return [div().text_size(12).text_color(on ? t.foreground : t.dim).child(`earlier: ${r.count} quiet space${r.count > 1 ? "s" : ""} ${this.showEarlier ? "▴" : "▾"}`)];
    }
    if (r.kind === "new" || r.kind === "space") {
      const label = r.kind === "new" ? "new tab" : r.machine ? `new space on ${r.machine}` : "new space";
      return [div().w(12).text_color(t.muted).child("+"), div().text_color(t.muted).child(label)];
    }
    const who = r.mine.map((a) => a.program?.name ?? "agent").join(" · ");
    const here = r.w.active && r.ctx.active;
    return [
      this.glyph(t, r.ctx.status),
      div().flex_1().truncate().text_color(t.foreground).when(here, (d) => d.font_semibold()).child(r.ctx.name),
      ...(r.ctx.status === "blocked" ? [div().text_size(11).text_color(t.blocked).child("needs you")] : []),
      ...(r.ctx.status === "done" ? [div().text_size(11).text_color(t.done).child("finished")] : []),
      div().text_size(11).text_color(t.dim).child(who + (r.team ? `  +${r.team}` : "")),
    ];
  }
}
