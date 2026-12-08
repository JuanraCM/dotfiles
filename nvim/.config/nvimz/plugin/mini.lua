-- mini.nvim: icons (picked up by oil and snacks pickers), statusline and tabline
vim.pack.add({ "https://github.com/nvim-mini/mini.nvim" })

require("mini.icons").setup()
require("mini.statusline").setup()
require("mini.tabline").setup()
