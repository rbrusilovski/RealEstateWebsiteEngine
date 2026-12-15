/** Bad flags, unknown command, missing required path: exit 2 with a one-line message. */
export class UsageError extends Error {
  constructor(message, { usage } = {}) {
    super(message);
    this.name = 'UsageError';
    this.usage = usage;
  }
}

/** Engine data invalid, malformed suppressions file, internal failure: exit 2. */
export class EngineError extends Error {
  constructor(message, { code = 'ENGINE-ERROR', cause } = {}) {
    super(message, cause ? { cause } : undefined);
    this.name = 'EngineError';
    this.code = code;
  }
}
