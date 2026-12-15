import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';

/** Ajv 2020-12 instance in strict mode with ajv-formats. */
export function makeAjv() {
  const ajv = new Ajv2020({ strict: true, allErrors: true });
  addFormats(ajv);
  return ajv;
}
