vim.o.number = true

-- Native autocompletion: LSP (through 'omnifunc') first, then words from open buffers
vim.o.autocomplete = true
vim.o.complete = "o,.,w,b,u"
vim.o.completeopt = "menuone,noselect,popup"
