### Feature

**Set up, then hand off.** You create the worktree and a Herdr space. The `planner` agent (Opus) plans there, spawns `implementer` (Sonnet), verifies, opens a draft GitHub PR, and asks the human to validate.

1. **Intake.** Issue URL → `gh issue view <url> --json number,title,body,labels,comments,url`. Bare description → use as-is. Restate the goal. Branch and `<slug>`: `<issue-number>-<kebab-slug>`, or `<kebab-slug>` without an issue.
2. **Worktree.** From the repo run `wt switch --create <branch> --no-cd --format=json </dev/null` and read `.path`. If it fails on hook approval, show the listed commands and ask; re-run with `--yes` only if approved, or `--no-hooks` if skipped. Then add `.plans/` to `$(git -C <path> rev-parse --git-common-dir)/info/exclude` if missing, and write the issue (or description) to `<path>/.plans/<slug>.issue.md`.
3. **Hand off.** Open a new Herdr space running the planner in the worktree:

    ```bash
    herdr-app do space.new --name <branch> --folder <path> --tab plan \
      --argv '["claude","--agent","planner"]' \
      --task "Feature: <goal>. Issue: .plans/<slug>.issue.md. Plan file: .plans/<slug>.md."
    ```

    Confirm with `herdr-app ls` that the space and terminal exist.

From here `planner` owns plan → implement → verify → draft PR → human validation.

**Reply:** branch, worktree path, Herdr space name, and that `planner` has the work and will open the draft PR when done.
