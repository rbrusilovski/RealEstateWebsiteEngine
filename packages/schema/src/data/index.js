// Data schemas factory (plan 5.8).
import { z as defaultZ } from 'zod';
import { createSourceSchema } from './source.js';
import { createRuleSchema } from './rule.js';
import { createDataFileSchemas } from './data-file.js';
import { createKnowledgeSchema } from './knowledge.js';

/** @param {{ z?: import('zod').z }} [deps] */
export function createDataSchemas({ z = defaultZ } = {}) {
  const source = createSourceSchema(z);
  const rule = createRuleSchema(z, source);
  const files = createDataFileSchemas(z, { source, rule });
  const knowledgeFrontmatter = createKnowledgeSchema(z, source);
  return { source, rule, ...files, knowledgeFrontmatter };
}
