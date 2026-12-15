// CLI commands with no MCP tool, each with the reason (Step 1.3). The registry cross-check (Step 1.4)
// requires every `re-engine` command to map to exactly one tool (`cliCommand`) or one entry here.

/** @type {ReadonlyArray<{ command: string, reason: string }>} */
export const CLI_ONLY = Object.freeze([
  Object.freeze({
    command: 'help',
    reason: 'Prints the CLI usage text for people at a terminal; MCP clients discover tools, their inputs and descriptions through tools/list instead.',
  }),
]);
