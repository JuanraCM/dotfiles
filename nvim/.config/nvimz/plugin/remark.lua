-- Review comments on code, exported as one prompt to paste into a coding agent
vim.pack.add({ "https://github.com/smnatale/remark.nvim" })

require("remark").setup({
  -- Show each comment's first line next to its code while reviewing
  virtual_text = true,
})

local map = vim.keymap.set

map({ "n", "x" }, "<leader>rc", "<cmd>RemarkComment<cr>", { desc = "Remark: comment line or selection" })
map("n", "<leader>rf", "<cmd>RemarkComment!<cr>", { desc = "Remark: comment whole file" })
map("n", "<leader>rl", "<cmd>RemarkComments<cr>", { desc = "Remark: list comments" })
map("n", "<leader>re", "<cmd>RemarkEdit<cr>", { desc = "Remark: edit comment" })
map("n", "<leader>rx", "<cmd>RemarkDelete<cr>", { desc = "Remark: delete comment" })
map("n", "<leader>rX", "<cmd>RemarkClear<cr>", { desc = "Remark: clear review" })
map("n", "<leader>rd", "<cmd>RemarkDone<cr>", { desc = "Remark: copy review for the agent" })
