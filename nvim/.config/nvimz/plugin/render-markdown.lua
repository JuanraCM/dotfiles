-- Render markdown in the buffer, for reading plans and notes written by agents.
-- Toggled with <leader>tm, set with the other toggles in snacks.lua.
vim.pack.add({ "https://github.com/MeanderingProgrammer/render-markdown.nvim" })

require("render-markdown").setup({})
