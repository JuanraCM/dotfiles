-- Keep parsers in sync with the plugin. Must exist before vim.pack.add runs.
vim.api.nvim_create_autocmd("PackChanged", {
  callback = function(ev)
    if ev.data.spec.name == "nvim-treesitter" and ev.data.kind == "update" then
      vim.cmd("TSUpdate")
    end
  end,
})

vim.pack.add({ { src = "https://github.com/nvim-treesitter/nvim-treesitter", version = "main" } })

-- Installs only missing parsers, so this is a no-op after the first run.
require("nvim-treesitter").install({
  "bash",
  "css",
  "gitcommit",
  "gitignore",
  "javascript",
  "json",
  "lua",
  "markdown",
  "markdown_inline",
  "nix",
  "ruby",
  "toml",
  "typescript",
  "vim",
  "yaml",
})

-- Start highlighting for every buffer whose language has a parser.
vim.api.nvim_create_autocmd("FileType", {
  callback = function(ev)
    pcall(vim.treesitter.start, ev.buf)
  end,
})
