# nvimz

A minimal, lightweight rewrite of the Neovim config in `../nvim`. It will replace that config once it covers what is needed.

The config is built to assist agentic engineering: reviewing, navigating and steering work done by coding agents. It is not a full IDE setup.

## Rules

- Always prefer native Neovim features over plugins. Add a plugin only when no built-in feature does the job well enough.
- Manage plugins with the built-in `vim.pack`. Do not add lazy.nvim or any other package manager.
- Port behavior from `../nvim` only when it is still needed. Do not copy it wholesale.

## Layout

- `init.lua` sets options that must exist before plugins load, such as `mapleader`.
- `plugin/<name>.lua` holds one plugin or feature per file: its `vim.pack.add`, setup and keymaps. Neovim sources these files after `init.lua`.

## Running

- Plugins install to `~/.local/share/nvimz/site/pack/core/opt`.
- Check a change loads cleanly with `NVIM_APPNAME=nvimz nvim --headless -c 'qa!'`.
