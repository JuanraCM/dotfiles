local map = vim.keymap.set

-- Keep the cursor centered when scrolling half pages
map("n", "<C-d>", "<C-d>zz", { desc = "Scroll down and center" })
map("n", "<C-u>", "<C-u>zz", { desc = "Scroll up and center" })

-- Keep search matches centered and unfolded
map("n", "n", "nzzzv", { desc = "Next match and center" })
map("n", "N", "Nzzzv", { desc = "Previous match and center" })

-- Move by screen line over wrapped lines, unless a count is given
map("n", "j", "v:count == 0 ? 'gj' : 'j'", { expr = true, silent = true })
map("n", "k", "v:count == 0 ? 'gk' : 'k'", { expr = true, silent = true })

map("n", "<leader>tw", function()
  vim.wo.wrap = not vim.wo.wrap
  vim.notify("Line wrap: " .. (vim.wo.wrap and "enabled" or "disabled"))
end, { desc = "Toggle line wrap" })
