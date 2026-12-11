-- mini.nvim: icons (picked up by oil and snacks pickers), statusline, tabline and key clues
vim.pack.add({ "https://github.com/nvim-mini/mini.nvim" })

require("mini.icons").setup()

-- Statusline: mode and filename on the left, filetype and cursor position on the right
local statusline = require("mini.statusline")
statusline.setup({
  content = {
    active = function()
      local mode, mode_hl = statusline.section_mode({ trunc_width = 120 })
      local filename = statusline.section_filename({ trunc_width = 140 })
      local filetype = vim.bo.filetype
      if filetype ~= "" then
        filetype = MiniIcons.get("filetype", filetype) .. " " .. filetype
      end
      return statusline.combine_groups({
        { hl = mode_hl, strings = { mode } },
        "%<", -- Truncate from here when the window is narrow
        { hl = "MiniStatuslineFilename", strings = { filename } },
        "%=", -- Right align from here
        { hl = "MiniStatuslineFileinfo", strings = { filetype } },
        { hl = mode_hl, strings = { "%l:%v" } },
      })
    end,
  },
})
require("mini.tabline").setup()

-- Git hunks in the sign column.
-- Built-in mappings: gh/gH apply (stage) / reset as operators and textobject, [h ]h [H ]H to move.
local diff = require("mini.diff")
diff.setup({
  view = {
    style = "sign",
    signs = { add = "┃", change = "┃", delete = "_" },
  },
})

-- Same keys as the old gitsigns setup
local function hunk_action(action)
  return function()
    local from, to = vim.fn.line("."), vim.fn.line("v")
    diff.do_hunks(0, action, { line_start = math.min(from, to), line_end = math.max(from, to) })
  end
end
vim.keymap.set({ "n", "x" }, "<leader>hs", hunk_action("apply"), { desc = "Stage hunk" })
vim.keymap.set({ "n", "x" }, "<leader>hr", hunk_action("reset"), { desc = "Reset hunk" })
vim.keymap.set("n", "<leader>hi", function() diff.toggle_overlay(0) end, { desc = "Toggle diff overlay" })
vim.keymap.set("n", "<C-n>", function() diff.goto_hunk("next") end, { desc = "Next hunk" })
vim.keymap.set("n", "<C-p>", function() diff.goto_hunk("prev") end, { desc = "Previous hunk" })

-- Show the next available keys after a trigger, like which-key
local clue = require("mini.clue")
clue.setup({
  window = { delay = 300 },
  triggers = {
    { mode = { "n", "x" }, keys = "<Leader>" },
    { mode = { "n", "x" }, keys = "g" },
    { mode = { "n", "x" }, keys = "z" },
    { mode = { "n", "x" }, keys = "[" },
    { mode = { "n", "x" }, keys = "]" },
    { mode = { "n", "x" }, keys = "'" },
    { mode = { "n", "x" }, keys = "`" },
    { mode = { "n", "x" }, keys = '"' },
    { mode = { "i", "c" }, keys = "<C-r>" },
    { mode = "n", keys = "<C-w>" },
    { mode = "i", keys = "<C-x>" },
  },
  clues = {
    { mode = "n", keys = "<Leader>b", desc = "+Buffers" },
    { mode = "n", keys = "<Leader>f", desc = "+Find" },
    { mode = "n", keys = "<Leader>g", desc = "+Go-to" },
    { mode = { "n", "x" }, keys = "<Leader>h", desc = "+Hunks" },
    { mode = { "n", "x" }, keys = "<Leader>r", desc = "+Remark" },
    { mode = "n", keys = "<Leader>t", desc = "+Toggles" },
    clue.gen_clues.builtin_completion(),
    clue.gen_clues.g(),
    clue.gen_clues.z(),
    clue.gen_clues.square_brackets(),
    clue.gen_clues.marks(),
    clue.gen_clues.registers(),
    clue.gen_clues.windows(),
  },
})
