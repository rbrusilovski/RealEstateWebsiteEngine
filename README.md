# website-engine

Real estate website engine: a Claude Code plugin with schemas, rule data and the `re-engine` CLI.

Status: Phase 1 (foundation and contracts) in progress. Full README written in task T13.

## Shared snapshot

The orchestrator's `process/sync.sh` (outside this repo) writes `engine/` (no `node_modules`, `.git` or
build output) and `engine.bundle` (`git bundle --all`) to the shared project folder. To restore a
working copy: `git clone engine.bundle website-engine`.
