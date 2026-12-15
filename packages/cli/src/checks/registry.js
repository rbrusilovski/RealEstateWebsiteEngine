// Check plugin registry (plan 6.4, C12): validates plugins against the rule registry.
import { CHECK_ID_RE, safeParseBounded } from '@website-engine/schema';
import { z } from '@website-engine/schema';
import { EngineError } from '../util/errors.js';

export const PLUGIN_INPUTS = Object.freeze(['dist', 'site', 'intake']);
export const PLUGIN_COMMANDS = Object.freeze(['check', 'intake-validate', 'content-validate']);

/** Validate one plugin against the rules; throws EngineError on any problem. */
export function validatePlugin(plugin, rules) {
  const fail = (msg) => { throw new EngineError(`invalid check plugin ${plugin?.id ?? '(no id)'}: ${msg}`); };
  if (!plugin || typeof plugin !== 'object') fail('not an object');
  if (typeof plugin.id !== 'string' || !CHECK_ID_RE.test(plugin.id) || plugin.id.startsWith('engine.')) fail('id must look like area.name (e.g. core.html-basics)');
  if (typeof plugin.title !== 'string' || !plugin.title) fail('title is required');
  if (typeof plugin.run !== 'function') fail('run must be a function');
  if (!Array.isArray(plugin.tags)) fail('tags must be an array');
  if (!Array.isArray(plugin.inputs) || plugin.inputs.some((i) => !PLUGIN_INPUTS.includes(i))) fail(`inputs must be a list of ${PLUGIN_INPUTS.join(', ')}`);
  const commands = plugin.commands ?? ['check'];
  if (!Array.isArray(commands) || commands.some((c) => !PLUGIN_COMMANDS.includes(c))) fail(`commands must be a list of ${PLUGIN_COMMANDS.join(', ')}`);
  if (!Array.isArray(plugin.rules) || plugin.rules.length === 0) fail('rules must list every rule id it may report');
  for (const id of plugin.rules) {
    const rule = rules.get(id);
    if (!rule) fail(`declares rule ${id}, which is missing from the rule data`);
    if (rule.check !== plugin.id) fail(`declares rule ${id}, but that rule's check is ${rule.check}`);
  }
  for (const [id, make] of Object.entries(plugin.paramsSchemas ?? {})) {
    if (!plugin.rules.includes(id)) fail(`paramsSchemas has ${id}, which is not in its rules`);
    if (typeof make !== 'function') fail(`paramsSchemas.${id} must be a function (z) => schema`);
    const params = rules.get(id).params;
    const r = safeParseBounded(make(z), params ?? {});
    if (!r.success) fail(`params of rule ${id} are invalid: ${r.error.issues.map((i) => `${i.path.join('.') || '(root)'} ${i.message}`).join('; ')}`);
  }
}

/** Ordered set of validated plugins. */
export class CheckRegistry {
  /** @param {import('../types.js').RuleRegistry} rules */
  constructor(rules) {
    this.rules = rules;
    /** @type {any[]} */
    this.plugins = [];
  }

  register(plugin) {
    validatePlugin(plugin, this.rules);
    if (this.plugins.some((p) => p.id === plugin.id)) throw new EngineError(`invalid check plugin ${plugin.id}: duplicate id`);
    this.plugins.push(plugin);
    return this;
  }

  all() { return [...this.plugins]; }
}
