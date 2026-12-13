# Shared instructions

Use `AGENTS.md` as the shared project rules and `documentation/PROJECT_BRIEF.md` as the approved product scope. Read `documentation/IMPLEMENTATION_STATUS.md` for the distinction between working local features, UI previews, and production work. Follow `frontend/AGENTS.md` inside the application. Do not maintain a conflicting second brief.

## Testing and roles

Follow "Isolated browser testing" in `AGENTS.md`: browser tests run on their own server (port 3100) against `.test-runtime/data`, never against the dev server on port 3000 or `database/local/`, and all test cleanup goes through `tests/support/safe-fs.ts`. Staff roles are only SUPER_ADMIN and ADMIN; the EDITOR role is removed, and its historical audit entries are preserved.

## Git workflow — all future development sessions

Follow the Git workflow in `AGENTS.md`:

- Accumulate related changes; do not create a Git commit after every individual change.
- Continue implementing and testing normally without committing or interrupting routine development to request a commit.
- Commit only when the owner explicitly requests or approves that commit. Previous commit approval does not carry forward to subsequent changes.
- Never push without the owner's explicit approval for the push; approval to commit is not approval to push.
- Preserve all existing commits and Git history. Do not amend, rewrite, squash, rebase, reset away, or remove existing commits.
- Do not commit this instruction update. Apply these rules immediately and in every future session for this project.
