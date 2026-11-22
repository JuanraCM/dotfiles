### Issue

**Write or update one GitHub issue with the `gh-issue` skill.**

1. **Intake.** Issue URL or number → update. Description → new. Find the target repo with `gh repo view --json nameWithOwner`. None found → ask.
2. **Draft.** Invoke the `gh-issue` skill with the URL or description. Missing intent or acceptance criteria → ask, do not guess.
3. **Ask.** Show the title and body. Wait for approval before `gh issue create` or `gh issue edit`. This pause is mandatory.
4. **Publish.** Run the command from the skill. Confirm with `gh issue view <url> --json title,body`.

**Reply:** issue URL, new or updated, and the title.
