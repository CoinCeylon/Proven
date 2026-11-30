# Contributing to Proven

## Commit messages

Every commit message must follow [Conventional Commits 1.0.0](https://www.conventionalcommits.org/en/v1.0.0/), including the final commit message when squash-merging a pull request.

```text
<type>[(<scope>)][!]: <description>
```

Use `feat` for new features and `fix` for bug fixes. Use types such as `docs`, `test`, or `chore` when they describe the change. The scope is optional. Mark breaking changes with `!` before the colon or a `BREAKING CHANGE:` footer.

If you add a body or footer, separate it from the preceding section with a blank line.

```text
chore: initialize repository structure
feat(escrow): add milestone payouts
fix(relayer): retry failed result submissions
```
