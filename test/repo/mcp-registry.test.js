// Step 1.4: the CLI/MCP registry cross-check (roadmap § 1.8). Every `re-engine` command maps to exactly one
// MCP tool (its `cliCommand`) or one CLI-only entry with a reason; every tool name is unique snake_case;
// every non-null `cliCommand` names a real command (lookup tools carry `cliCommand: null`); every tool's
// `inputSchema` compiles in Ajv 2020-12 strict mode. The check is a pure function so a fake command list
// proves it bites.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeAjv } from '../helpers/ajv.js';
import { COMMANDS } from '../../packages/cli/src/commands/index.js';
import { TOOLS, CLI_ONLY } from '../../packages/mcp/src/tools/index.js';

const SNAKE_CASE = /^[a-z][a-z0-9]*(?:_[a-z0-9]+)*$/;
const MIN_REASON = 20;

/**
 * Cross-check the CLI command registry against the MCP tool registry and the CLI-only list.
 * @param {{ commands: Array<{ name: string }>, tools: Array<{ name: string, cliCommand: string|null, inputSchema?: object }>, cliOnly: Array<{ command: string, reason: string }> }} reg
 * @returns {string[]} one line per problem; empty when the registries agree
 */
function crossCheck({ commands, tools, cliOnly }) {
  const problems = [];
  const commandNames = new Set(commands.map((c) => c.name));

  const seenTools = new Set();
  for (const t of tools) {
    if (typeof t.name !== 'string' || !SNAKE_CASE.test(t.name)) problems.push(`tool name "${t.name}" is not snake_case`);
    if (seenTools.has(t.name)) problems.push(`tool name "${t.name}" is used twice`);
    seenTools.add(t.name);
    if (t.cliCommand === null) continue; // a lookup tool that wraps no command (Step 6.5)
    if (typeof t.cliCommand !== 'string') problems.push(`tool "${t.name}": cliCommand must be a command name or null`);
    else if (!commandNames.has(t.cliCommand)) problems.push(`tool "${t.name}": cliCommand "${t.cliCommand}" is not a re-engine command`);
  }

  for (const e of cliOnly) {
    if (!commandNames.has(e.command)) problems.push(`CLI-only entry "${e.command}" is not a re-engine command`);
    if (typeof e.reason !== 'string' || e.reason.trim().length < MIN_REASON) {
      problems.push(`CLI-only entry "${e.command}": reason must be at least ${MIN_REASON} characters`);
    }
  }

  for (const name of commandNames) {
    const byTool = tools.filter((t) => t.cliCommand === name).map((t) => `tool ${t.name}`);
    const byCliOnly = cliOnly.filter((e) => e.command === name).map(() => 'CLI-only entry');
    const mapped = [...byTool, ...byCliOnly];
    if (mapped.length === 0) problems.push(`command "${name}" has no MCP tool and no CLI-only reason`);
    else if (mapped.length > 1) problems.push(`command "${name}" maps to more than one entry (${mapped.join(', ')})`);
  }

  const ajv = makeAjv();
  for (const t of tools) {
    try {
      ajv.compile(t.inputSchema);
    } catch (err) {
      problems.push(`tool "${t.name}": inputSchema does not compile in Ajv 2020-12 strict mode (${err.message})`);
    }
  }
  return problems;
}

const REAL = { commands: COMMANDS, tools: TOOLS, cliOnly: CLI_ONLY };
const tool = (name, cliCommand, inputSchema = { type: 'object', properties: {}, additionalProperties: false }) => ({ name, cliCommand, inputSchema });

test('the real registries agree: every command has exactly one tool or CLI-only reason', () => {
  assert.deepEqual(crossCheck(REAL), []);
  // Sanity: the check really looked at every command.
  for (const c of COMMANDS) {
    const n = TOOLS.filter((t) => t.cliCommand === c.name).length + CLI_ONLY.filter((e) => e.command === c.name).length;
    assert.equal(n, 1, c.name);
  }
});

test('every tool inputSchema compiles in Ajv 2020-12 strict mode and is a closed object', () => {
  const ajv = makeAjv();
  for (const t of TOOLS) {
    const validate = ajv.compile(t.inputSchema);
    assert.equal(t.inputSchema.type, 'object', t.name);
    assert.equal(validate({ no_such_argument: true }), false, `${t.name} accepts unknown arguments`);
  }
});

test('tool names are unique snake_case and non-null cliCommands name a command', () => {
  const names = TOOLS.map((t) => t.name);
  assert.equal(new Set(names).size, names.length);
  for (const t of TOOLS) {
    assert.match(t.name, SNAKE_CASE);
    if (t.cliCommand !== null) assert.ok(COMMANDS.some((c) => c.name === t.cliCommand), t.name);
  }
});

test('bites: a fake command with no tool and no CLI-only reason is reported', () => {
  const commands = [...COMMANDS, { name: 'review validate' }];
  assert.deepEqual(crossCheck({ ...REAL, commands }), ['command "review validate" has no MCP tool and no CLI-only reason']);
});

test('bites: a command mapped twice, a short reason and a stray CLI-only entry are reported', () => {
  const problems = crossCheck({
    commands: [{ name: 'check' }, { name: 'help' }],
    tools: [tool('check', 'check')],
    cliOnly: [{ command: 'check', reason: 'also CLI only, at length here' }, { command: 'help', reason: 'too short' }, { command: 'gone', reason: 'a command that no longer exists anywhere' }],
  });
  assert.deepEqual(problems, [
    'CLI-only entry "help": reason must be at least 20 characters',
    'CLI-only entry "gone" is not a re-engine command',
    'command "check" maps to more than one entry (tool check, CLI-only entry)',
  ]);
});

test('bites: bad tool names, duplicate names, unknown cliCommand and a schema Ajv strict refuses', () => {
  const problems = crossCheck({
    commands: [{ name: 'check' }],
    tools: [
      tool('check', 'check'),
      tool('lookupRule', null),
      tool('lookup_rule', null),
      tool('lookup_rule', null),
      tool('stale_x', 'data stale'),
      tool('bad_schema', null, { type: 'object', properties: {}, notAKeyword: true }),
      tool('bad_cli', 42),
    ],
    cliOnly: [],
  });
  assert.deepEqual(problems.filter((p) => !p.includes('inputSchema')), [
    'tool name "lookupRule" is not snake_case',
    'tool name "lookup_rule" is used twice',
    'tool "stale_x": cliCommand "data stale" is not a re-engine command',
    'tool "bad_cli": cliCommand must be a command name or null',
  ]);
  const schemaProblems = problems.filter((p) => p.includes('inputSchema'));
  assert.equal(schemaProblems.length, 1);
  assert.match(schemaProblems[0], /^tool "bad_schema": inputSchema does not compile in Ajv 2020-12 strict mode \(.*notAKeyword/);
});

test('lookup tools (cliCommand null) are allowed and need no command', () => {
  assert.deepEqual(crossCheck({ ...REAL, tools: [...TOOLS, tool('rule_lookup', null)] }), []);
});
