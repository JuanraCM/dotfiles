// picker-base: the shared Picker view. Source of truth: mods/picker-base/picker.js.
// Each picker mod keeps a copy as ./picker.js (Herdr doesn't let a mod import another
// mod's files). Don't edit a copy: edit this file, then run mods/picker-base/sync.
//
// A popup framed like a focused pane (mod.json "frame": "none"): a title and status line,
// an optional filter input, a list of rows in sections, and a footer with the keys.
//
// A subclass provides:
//   heading                  the title (a field, or a getter)
//   items()                  the rows: [{ id, section?, ... }]; a section title is drawn where section changes
//   row(item, on, t)         the row's contents, an array of elements (the row itself is drawn here)
//   actions()                [{ key, label, run(item, cx), confirm? }]; the first one is the main action
//                            (enter, a click, and "o" in list mode). confirm: press the key twice
// and may provide:
//   setup(props, cx)         its own init
//   load(cx)                 (re)loads the items: runs once at start and on "r"
//   status(t)                an element or text beside the title (default: error, spinner or this.note)
//   head(section, items, t)  a section title's contents
//   empty()                  the text when there are no rows
//   onQuery()                runs after the filter changes (default: select the first row)
// and may set in setup:
//   filter                   placeholder text: typing filters (this.query), so keys need ctrl
//   shown                    rows shown before the list scrolls (default 10)
//   error, loading, note     what status() shows
//
// Keys. List mode: j/k, ctrl-n/ctrl-p or arrows move, ctrl-d/ctrl-u jump, g/G first/last,
// o/enter main action, r refresh, q/esc close. An action's key runs it, before any of these.
// Filter mode: typing filters; arrows or ctrl-n/ctrl-p move, enter main action, esc close,
// ctrl-<key> actions run.

import { View, div, svg } from "gpui-kit";
import { v_flex, h_flex, InputState, Input } from "gpui-base";
import { theme, props, layout, settings, closeOverlay, nextCommand } from "herdr";

export const SPINNER = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"];
const ROW_H = 32;
const HEAD_H = 28;

// The layout's focused-pane border: the picker draws its own frame in it.
export function frameColor(t) {
  const find = (node) => (node?.id === "main" ? node : (node?.children ?? []).map(find).find(Boolean));
  const color = find(layout())?.content?.pane?.focus?.color ?? "accent";
  return t[color] ?? color;
}

// A small outlined label, e.g. badge("draft", t.dim).
export const badge = (text, color) => div().flex_none().px(6).text_size(11).border_1().border_color(color).text_color(color).child(text);

export class Picker extends View {
  init(p, cx) {
    this.heading = "";
    this.filter = null;
    this.shown = 10;
    this.query = "";
    this.at = 0;
    this.scroll = 0; // px
    this.confirm = null; // [key, item id] pressed once
    this.ask = null; // { placeholder, submit(text, cx) } while a prompt is open
    this.error = null;
    this.loading = false;
    this.note = "";
    this.handle = cx.focus_handle();
    this.setup?.(p, cx);
    if (this.filter !== null) {
      this.input = InputState.new({ placeholder: this.filter });
      this.input.on("change", (_e, cx) => {
        this.query = this.input.value();
        this.scroll = 0;
        this.onQuery();
        cx.notify();
      });
      this.input.on("submit", (_e, cx) => this.act(this.actions()[0], cx));
      this.input.focus();
      cx.timer.after(600, () => this.input.focus());
    } else {
      this.handle.focus();
      cx.timer.after(150, () => this.handle.focus());
    }
    // As a pane, pane.go hands over the keyboard with "focus".
    cx.spawn(async () => {
      for (;;) if ((await nextCommand()) === "focus") this.refocus();
    });
    this.load?.(cx);
  }

  // Defaults a subclass may replace.
  items() {
    return [];
  }
  row(item) {
    return [div().child(String(item.id))];
  }
  actions() {
    return [];
  }
  empty() {
    return this.loading ? "…" : "Nothing here";
  }
  onQuery() {
    this.at = 0;
  }
  status(t) {
    if (this.error) return div().truncate().text_color(t.ansi1).child(this.error.split("\n")[0]);
    if (this.loading) return div().text_color(t.dim).frames(SPINNER.map((s) => `${s} loading`), 90);
    return div().truncate().text_color(t.dim).child(this.note ?? "");
  }
  head(section, items, t) {
    return [div().child(String(section).toUpperCase()), div().text_color(t.muted).child(String(items.length))];
  }

  // Helpers for subclasses.
  get selected() {
    return this.items()[this.at];
  }
  select(id) {
    const i = this.items().findIndex((x) => x.id === id);
    if (i >= 0) this.at = i;
  }
  close() {
    if (props()?.overlay) closeOverlay(props().overlay);
  }
  // Opens a one-line prompt under the title; submit(text, cx) gets the trimmed text.
  // Call it from a key or click handler (it makes an input).
  prompt(placeholder, submit, cx) {
    this.ask = { submit };
    this.answer = InputState.new({ placeholder });
    this.answer.on("submit", (_e, cx) => {
      const text = this.answer.value().trim();
      if (!text || !this.ask) return;
      this.stopAsk();
      submit(text, cx);
      cx.notify();
    });
    // The input mounts on the next render: focus it once it's there.
    cx.timer.after(50, () => this.answer.focus());
  }
  stopAsk() {
    this.ask = null;
    this.refocus();
  }
  refocus() {
    if (this.input) this.input.focus();
    else this.handle.focus();
  }

  move(to) {
    const n = this.items().length;
    this.at = n ? Math.max(0, Math.min(n - 1, to)) : 0;
  }

  act(action, cx) {
    if (!action) return;
    const item = this.selected;
    if (action.confirm) {
      const want = [action.key, item?.id];
      if (this.confirm?.[0] !== want[0] || this.confirm?.[1] !== want[1]) {
        this.confirm = want;
        return cx.notify();
      }
    }
    this.confirm = null;
    action.run(item, cx);
    cx.notify();
  }

  key(e, cx) {
    const k = e.key, ctrl = e.modifiers.control;
    if (this.ask) {
      if (k !== "escape") return;
      this.stopAsk();
      cx.stop_propagation();
      return cx.notify();
    }
    const chord = ctrl ? `ctrl-${k}` : (e.key_char ?? k);
    const n = this.items().length;
    const action = this.actions().find((a) => a.key === chord && (ctrl || this.filter === null));
    if (!action || !this.confirm || this.confirm[0] !== action.key) this.confirm = null;
    if (k === "escape" || (this.filter === null && !ctrl && k === "q")) return this.close();
    if (action) this.act(action, cx);
    else if (k === "down" || chord === "ctrl-n" || (this.filter === null && chord === "j")) this.move(this.at + 1);
    else if (k === "up" || chord === "ctrl-p" || (this.filter === null && chord === "k")) this.move(this.at - 1);
    else if (k === "pagedown" || chord === "ctrl-d") this.move(this.at + (this.filter === null ? 5 : this.shown));
    else if (k === "pageup" || chord === "ctrl-u") this.move(this.at - (this.filter === null ? 5 : this.shown));
    else if (this.filter !== null) return;
    else if (chord === "g") this.move(0);
    else if (chord === "G") this.move(n - 1);
    else if (chord === "o" || k === "enter") this.act(this.actions()[0], cx);
    else if (chord === "r" && this.load) this.load(cx);
    else return;
    cx.stop_propagation();
    cx.notify();
  }

  hints() {
    const ask = this.ask;
    if (ask) return "↵ ok · esc cancel";
    const acts = this.actions();
    const list = this.filter === null;
    const keyOf = (a, i) => (i === 0 ? (list ? "o" : "enter") : a.confirm ? `${a.key} ${a.key}` : a.key);
    return [
      list ? "j/k move" : "ctrl-n/p move",
      ...acts.map((a, i) => `${keyOf(a, i)} ${a.label}`),
      ...(list && this.load ? ["r refresh"] : []),
      list ? "q close" : "esc close",
    ].join(" · ");
  }

  render(cx) {
    const t = theme();
    const items = this.items();
    this.at = Math.min(this.at, Math.max(0, items.length - 1));
    const confirming = this.confirm && this.actions().find((a) => a.key === this.confirm[0]);

    // One continuous strip: each row (and the section title before it) at a fixed y.
    // Scrolling moves the strip only as far as it takes to keep the selected row (and
    // its section's title) in view. Rows are placed at their edges from this model, not
    // stacked: GPUI rounds each height to whole pixels and a stack drifts.
    const listH = this.shown * ROW_H;
    const tops = [];
    let y = 0;
    items.forEach((it, i) => {
      const head = it.section !== undefined && (i === 0 || it.section !== items[i - 1].section);
      tops.push({ head, title: y, row: y + (head ? HEAD_H : 0) });
      y += (head ? HEAD_H : 0) + ROW_H;
    });
    const total = y;
    const fixed = total > listH;
    const maxScroll = Math.max(0, total - listH);
    const sel = tops[this.at];
    if (sel) {
      const from = sel.head ? sel.title : sel.row;
      if (from < this.scroll) this.scroll = from;
      if (sel.row + ROW_H > this.scroll + listH) this.scroll = sel.row + ROW_H - listH;
    }
    this.scroll = Math.max(0, Math.min(this.scroll, maxScroll));
    const place = (el, start, end) =>
      fixed ? el.absolute().left(0).right(0).top(start - this.scroll).bottom(listH - (end - this.scroll)) : el.flex_none().h(end - start);
    const visible = (start, end) => !fixed || (end > this.scroll && start < this.scroll + listH);

    const list = [];
    items.forEach((it, i) => {
      const { head, title, row } = tops[i];
      if (head && visible(title, row)) {
        const members = items.filter((x) => x.section === it.section);
        list.push(place(h_flex(), title, row).px(10).pb(4).gap(6).items_end().text_size(11).font_semibold().text_color(t.dim).children(this.head(it.section, members, t)));
      }
      if (!visible(row, row + ROW_H)) return;
      const on = i === this.at;
      list.push(
        place(h_flex(), row, row + ROW_H)
          .id(`row-${it.id}`)
          .px(10)
          .gap(10)
          .items_center()
          .cursor_pointer()
          .when(on, (s) => s.bg(t.selected))
          .hover((s) => s.bg(on ? t.selected : t.hover))
          .on_click((_e, cx) => {
            this.at = i;
            this.act(this.actions()[0], cx);
          })
          .children(this.row(it, on, t))
          .when(Boolean(on && confirming), (s) =>
            s.child(div().flex_none().text_size(12).text_color(t.ansi1).child(`${confirming.key} again to ${confirming.label}`)),
          ),
      );
    });

    const field = (state) =>
      h_flex()
        .h(34)
        .flex_none()
        .px(10)
        .gap(8)
        .items_center()
        .border_1()
        .border_color(state === this.answer ? t.accent : t.border)
        .bg(t.background)
        .when(state === this.input, (s) => s.child(svg("mods/workspace-chrome/search.svg").size(15).text_color(t.dim)))
        .child(Input.new(state).flex_1().h_full().text_size(12.8).text_color(t.foreground));

    return v_flex()
      .id("picker")
      .track_focus(this.handle)
      .on_key_down((e, cx) => this.key(e, cx))
      .w_full()
      .min_h(0)
      .p(14)
      .gap(8)
      .bg(t.background)
      .border(2)
      .border_color(frameColor(t))
      .text_size(13)
      .child(
        h_flex()
          .flex_none()
          .px(10)
          .gap(10)
          .items_center()
          .child(div().flex_none().text_size(15).font_semibold().text_color(t.foreground).child(this.heading))
          .child(div().flex_1().min_w(0).text_size(12).child(this.status(t))),
      )
      .when(Boolean(this.input), (s) => s.child(field(this.input)))
      .when(Boolean(this.ask), (s) => s.child(field(this.answer)))
      .child(
        items.length
          ? div()
              .id("picker-rows")
              .relative()
              .mb(4)
              .when(fixed, (el) => el.h(listH).overflow_hidden())
              .on_scroll_wheel((e, cx) => {
                this.scroll = Math.max(0, Math.min(this.scroll - e.delta.y, maxScroll));
                // The selection stays on screen, so the next frame doesn't scroll back to it.
                while (this.at < items.length - 1 && (tops[this.at].head ? tops[this.at].title : tops[this.at].row) < this.scroll) this.at++;
                while (this.at > 0 && tops[this.at].row + ROW_H > this.scroll + listH) this.at--;
                cx.notify();
              })
              .children(fixed ? list : [v_flex().children(list)])
          : div().px(10).py(8).text_color(t.dim).child(this.empty()),
      )
      .child(div().flex_none().px(10).text_size(11).text_color(t.dim).child(this.hints()));
  }
}
