# Agent hooks

Kiro reads every `*.json` in this directory at session start (version "v1"
standalone-hook format, shared by the Kiro CLI and IDE). Each hook runs a
script from `scripts/`.

## run-tests.json

Runs `node --test "tests/*.test.js"` (`scripts/hook-run-tests.mjs`) whenever
the agent creates or saves a file matching `src/rules/**.js` or `tests/**.js`.
On failure the hook prints the failing test names and the TAP tail so the
agent can fix them; on success it prints `TESTS PASSED`.

## public-copy-commit-guard.json

PreToolUse on `execute_bash`: `scripts/hook-pre-commit-scan.mjs` inspects the
pending shell command, and if it is a `git commit`, first runs
`scripts/scan-public-copy.mjs`. Forbidden public-copy terms (AI
vendor/model names, "voice" as a control claim, "no loading screens",
"Bellwick") in README.md, index.html, src/ or .kiro/steering cause exit 2
with `file:line` findings, which blocks the commit. `.kiro/steering/public-copy.md`
is exempt (it defines the terms).

## public-copy-on-request.json

UserPromptSubmit: when a prompt asks for the public-copy scan (e.g. "run the
public copy scan", "do a copy check"), `scripts/hook-scan-on-request.mjs`
runs the same scanner and reports PASS, or blocks the prompt with `file:line`
findings. Other prompts pass through untouched.

## Manual run

```
node scripts/scan-public-copy.mjs
node scripts/hook-run-tests.mjs
```
