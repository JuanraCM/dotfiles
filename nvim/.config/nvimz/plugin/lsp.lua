---@module "snacks"

-- nvim-lspconfig only ships server definitions (lsp/<name>.lua) for the built-in vim.lsp.
vim.pack.add({ "https://github.com/neovim/nvim-lspconfig" })

vim.lsp.config("rubocop", { cmd = { "bundle", "exec", "rubocop", "--lsp" } })
vim.lsp.config("sorbet", { cmd = { "bundle", "exec", "srb", "tc", "--lsp", "--disable-watchman" } })

vim.lsp.enable({
  "bashls",
  "jsonls",
  "lua_ls",
  "nil_ls",
  "rubocop",
  "sorbet",
  "tsc",
  "yamlls",
})

vim.api.nvim_create_autocmd("LspAttach", {
  callback = function(ev)
    local client = assert(vim.lsp.get_client_by_id(ev.data.client_id))

    -- Accepting an item with <C-y> applies snippets, imports and other edits
    if client:supports_method("textDocument/completion") then
      vim.lsp.completion.enable(true, client.id, ev.buf)
    end

    local function map(lhs, picker, desc)
      vim.keymap.set("n", lhs, picker, { buffer = ev.buf, desc = "[LSP] " .. desc })
    end

    map("<leader>gd", function() Snacks.picker.lsp_definitions() end, "Go to definition")
    map("<leader>fr", function() Snacks.picker.lsp_references() end, "Find references")
    map("<leader>fs", function() Snacks.picker.lsp_symbols() end, "Find symbols")
    map("<leader>fS", function() Snacks.picker.lsp_workspace_symbols() end, "Find workspace symbols")
  end,
})
