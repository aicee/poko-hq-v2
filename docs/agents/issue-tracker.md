# GitHub Issues

Use `gh` in this checkout for engineering issues and specs. Keep Helper customer data out of GitHub. Before filing, verify that `gh repo view --json nameWithOwner` returns `aicee/poko-hq-v2`. Stop if the target differs.

- Publish with `gh issue create --title "..." --body-file -`.
- Fetch with `gh issue view <n> --json number,title,body,labels,comments`.
- List with `gh issue list --state open` and filter with `--label` as needed.
- Update labels with `gh issue edit <n> --add-label` or `--remove-label` followed by the label name.
- Explain the resolution with `gh issue comment <n> --body "..."` before running `gh issue close <n>`.

Use GitHub sub-issues and blocking dependencies. If unavailable, put `Part of #<parent>` and `Blocked by: #<n>` in the child body. Work can start once all blockers are closed.

For wayfinding, label the map `wayfinder:map` and its children `wayfinder:<type>`. Assign yourself the first open, unassigned, unblocked child in map order. Record the decision on the child, close it and link it from the map.

**PRs as a request surface: no.**
