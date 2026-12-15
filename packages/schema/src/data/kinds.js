// Static map of data file kinds (C2). Later phases add a kind by editing this file; every kind keeps
// the `meta` envelope and may carry `rules`. `shape(z)` returns the kind-specific top-level keys.

export const DATA_KINDS = Object.freeze({
  rules: Object.freeze({
    title: 'Rule list',
    description: 'A file whose only body is `rules`.',
    shape: () => ({}),
  }),
});

export const DATA_KIND_NAMES = Object.freeze(Object.keys(DATA_KINDS));
