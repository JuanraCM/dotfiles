vim.o.number = true

-- Sync clipboard between OS and Neovim
vim.o.clipboard = "unnamedplus"

-- Native autocompletion: LSP (through 'omnifunc') first, then words from open buffers
vim.o.autocomplete = true
vim.o.complete = "o,.,w,b,u"
vim.o.completeopt = "menuone,noselect,popup"
