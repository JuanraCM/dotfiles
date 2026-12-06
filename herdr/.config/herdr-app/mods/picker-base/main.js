// picker-base: the shared Picker view (./picker.js) that every picker mod copies.
// This mod is its demo: it lists the mods built on it, with their keys. Enter opens one.
// Not bound to a key: run `mod.open {name: "picker-base"}` to look at it.

import { div } from "gpui-kit";
import { keys, run } from "herdr";
import { Picker, badge } from "./picker.js";

// The mods that keep a copy of picker.js (mods/picker-base/sync copies it into them).
const PICKERS = ["command-palette", "github", "switcher", "worktrees-picker"];

export default class PickerBase extends Picker {
  setup() {
    this.heading = "Pickers";
    this.note = "built on picker-base";
  }

  items() {
    const bound = keys();
    return PICKERS.map((name) => ({ id: name, section: "Mods", key: bound.find((k) => k.action === `mod.open:${name}`)?.keys }));
  }

  row(item, on, t) {
    return [
      div().flex_1().min_w(0).truncate().text_color(on ? t.foreground : t.muted).child(item.id),
      ...(item.key ? [badge(item.key, t.dim)] : []),
    ];
  }

  actions() {
    return [{ key: "enter", label: "open", run: (item) => item && (this.close(), run("mod.open", { name: item.id })) }];
  }
}
