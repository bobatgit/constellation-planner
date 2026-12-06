/**
 * Dependency zone rules.
 *
 * Gate P0-7 forbids the engine from reaching the DOM, React or the app. The
 * rules here catch package level and transitive edges; the source scan in
 * tools/scripts/check-purity.mjs catches browser globals and non-determinism.
 */
module.exports = {
  forbidden: [
    {
      name: 'engine-to-app',
      severity: 'error',
      comment: 'The engine must not depend on the app or the relay service.',
      from: { path: '^packages/engine' },
      to: { path: '^(apps|services)/' },
    },
    {
      name: 'engine-to-ui-or-ai',
      severity: 'error',
      comment: 'The engine is a lower layer than the AI and exporter packages.',
      from: { path: '^packages/engine' },
      to: { path: '^(packages/(ai|exporters)|react|react-dom)' },
    },
    {
      name: 'packages-to-app',
      severity: 'error',
      comment: 'Packages are consumed by the app, never the other way round.',
      from: { path: '^packages/' },
      to: { path: '^(apps|services)/' },
    },
    {
      name: 'no-circular',
      severity: 'error',
      comment: 'A cycle makes the module graph unusable for workers and for the Rust port.',
      from: {},
      to: { circular: true },
    },
    {
      name: 'no-unresolvable',
      severity: 'error',
      from: {},
      to: { couldNotResolve: true },
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: 'tsconfig.json' },
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'require', 'node', 'default'],
      extensions: ['.ts', '.tsx', '.js', '.mjs', '.json'],
    },
    exclude: { path: '(\\.test\\.ts$|\\.spec\\.ts$|\\.css$|^.+/dist/)' },
    reporterOptions: {
      text: { highlightFocused: true },
    },
  },
};
