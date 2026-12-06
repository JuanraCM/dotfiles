---@module "snacks"

vim.pack.add({ "https://github.com/stevearc/oil.nvim" })

require("oil").setup({
  view_options = {
    show_hidden = true,
  },
})

vim.keymap.set("n", "-", "<cmd>Oil<cr>", { desc = "Open parent directory" })

-- Scope file and grep pickers to the directory shown in the oil buffer
vim.api.nvim_create_autocmd("FileType", {
  pattern = "oil",
  callback = function(ev)
    local oil = require("oil")

    vim.keymap.set("n", "<leader>ff", function()
      Snacks.picker.files({ cwd = oil.get_current_dir(ev.buf) })
    end, { buffer = ev.buf, desc = "Oil find files" })
    vim.keymap.set("n", "<leader>fa", function()
      Snacks.picker.grep({ cwd = oil.get_current_dir(ev.buf) })
    end, { buffer = ev.buf, desc = "Oil grep" })
  end,
})
