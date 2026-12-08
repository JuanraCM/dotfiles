---@module "snacks"

vim.pack.add({ "https://github.com/folke/snacks.nvim" })

Snacks.setup({
  gitbrowse = {},
  indent = {},
  explorer = {},
  notifier = {},
  picker = {
    actions = {
      delete_files = function(picker)
        for _, item in ipairs(picker:selected({ fallback = true })) do
          if item.file then
            vim.fn.delete(item._path)
          end
        end

        picker:find()
      end,
    },
  },
})

-- Native autocomplete would pop up over the picker's own results
vim.api.nvim_create_autocmd("FileType", {
  pattern = "snacks_picker_input",
  callback = function(ev)
    vim.bo[ev.buf].autocomplete = false
  end,
})

local map = vim.keymap.set

-- Pickers
map("n", "<leader><leader>", function() Snacks.picker.buffers() end, { desc = "Buffers" })
map("n", "<leader>ff", function() Snacks.picker.files({ hidden = true }) end, { desc = "Find files" })
map("n", "<leader>fa", function() Snacks.picker.grep({ hidden = true }) end, { desc = "Grep" })
map({ "n", "v" }, "<leader>fw", function() Snacks.picker.grep_word({ hidden = true }) end, { desc = "Grep visual selection or word" })
map("n", "<leader>/", function() Snacks.picker.lines() end, { desc = "Grep current buffer lines" })
map("n", "<leader>fh", function() Snacks.picker.help() end, { desc = "Help tags" })
map("n", "<leader>fk", function() Snacks.picker.keymaps() end, { desc = "Keymaps" })
map("n", "<leader>fd", function() Snacks.picker.diagnostics() end, { desc = "Diagnostics" })
map("n", "<leader>fD", function() Snacks.picker.diagnostics_buffer() end, { desc = "Diagnostics current file" })
map("n", "<leader>fn", function() Snacks.picker.files({ cwd = vim.fn.stdpath("config") }) end, { desc = "Find nvim config" })
map("n", "<leader>fp", function()
  Snacks.picker.files({ cwd = vim.fs.joinpath(vim.fn.stdpath("data"), "site", "pack", "core", "opt") })
end, { desc = "Find nvim plugins" })
map("n", "<leader>fP", function() Snacks.picker.pickers() end, { desc = "Find pickers" })
map("n", "<leader>fR", function() Snacks.picker.resume() end, { desc = "Resume last picker" })

-- Git
map("n", "<leader>fc", function()
  Snacks.picker.git_log({ layout = "sidebar" })
end, { desc = "Git commits" })
map("n", "<leader>fC", function()
  Snacks.picker.git_log_file({ layout = "sidebar" })
end, { desc = "Git commits current file" })
map("n", "<leader>fg", function()
  Snacks.picker.git_status({ win = { input = { keys = { ["<c-r>"] = { "git_restore", mode = { "n", "i" } } } } }, layout = "sidebar" })
end, { desc = "Git status" })
map("n", "<leader>fb", function()
  Snacks.picker.git_branches()
end, { desc = "Git branches" })
map("n", "<leader>gr", function() Snacks.gitbrowse() end, { desc = "Open remote repository" })

-- Buffers. mini.tabline lists buffers by number, so left/right means lower/higher number.
map("n", "<S-h>", "<cmd>bprevious<cr>", { desc = "Previous buffer" })
map("n", "<S-l>", "<cmd>bnext<cr>", { desc = "Next buffer" })
map("n", "<leader>bd", function() Snacks.bufdelete() end, { desc = "Delete current buffer" })
map("n", "<leader>bo", function() Snacks.bufdelete.other() end, { desc = "Delete other buffers" })
map("n", "<leader>bl", function()
  local cur = vim.api.nvim_get_current_buf()
  Snacks.bufdelete(function(b) return b < cur end)
end, { desc = "Delete buffers to the left" })
map("n", "<leader>br", function()
  local cur = vim.api.nvim_get_current_buf()
  Snacks.bufdelete(function(b) return b > cur end)
end, { desc = "Delete buffers to the right" })

-- Explorer
map("n", "<c-e>", function() Snacks.explorer() end, { desc = "Toggle Explorer" })

-- Toggles notify their new state when switched
Snacks.toggle.option("wrap", { name = "Line wrap" }):map("<leader>tw")
Snacks.toggle.option("relativenumber", { name = "Relative numbers" }):map("<leader>tr")
Snacks.toggle({
  name = "Render markdown",
  get = require("render-markdown").get,
  set = require("render-markdown").set,
}):map("<leader>tm")
