// MCP tool registry (Step 1.3). Each entry: `name`, `title`, `description`, `inputSchema` (a JSON Schema
// 2020-12 object), `annotations`, `cliCommand` (the `re-engine` command it mirrors, or `null` for a lookup
// tool that wraps no command, Step 6.5) and `handler`. Handlers map arguments, call
// `@website-engine/cli/api` (loaded lazily, risk R3) and wrap the report; no rule logic lives here (A8).
// CLI commands without a tool are listed with a reason in `cli-only.js`.
import { VALIDATE_TOOLS } from './validate.js';
import { checkTool } from './check.js';
import { LOOKUP_TOOLS } from './lookup.js';

export { CLI_ONLY } from './cli-only.js';

export const TOOLS = Object.freeze([...VALIDATE_TOOLS, checkTool, ...LOOKUP_TOOLS]);
