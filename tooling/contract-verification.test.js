import { fileURLToPath, URL } from 'node:url';
import ts from 'typescript';
import { beforeAll, expect, test } from 'vitest';

const root = fileURLToPath(new URL('../', import.meta.url));
const configPath = fileURLToPath(
  new URL('../packages/shared/tsconfig.json', import.meta.url),
);
const config = ts.getParsedCommandLineOfConfigFile(
  configPath,
  {},
  {
    ...ts.sys,
    onUnRecoverableConfigFileDiagnostic: () => {
      throw new Error('Cannot read shared tsconfig');
    },
  },
);

function contractDiagnostics(mutate = (source) => source) {
  const options = {
    ...config.options,
    noEmit: true,
    incremental: false,
    composite: false,
  };
  const host = ts.createCompilerHost(options);
  const readSource = host.getSourceFile.bind(host);
  let visited = false;
  host.getSourceFile = (file, language, ...rest) => {
    const source = readSource(file, language, ...rest);
    if (source && file.replaceAll('\\', '/').endsWith('/shared/src/match.ts')) {
      visited = true;
      return ts.createSourceFile(file, mutate(source.text), language);
    }
    return source;
  };
  const program = ts.createProgram(config.fileNames, options, host);
  const errors = ts
    .getPreEmitDiagnostics(program)
    .filter((item) => item.category === ts.DiagnosticCategory.Error);
  expect(visited).toBe(true);
  return errors;
}

beforeAll(() => {
  const diagnostics = contractDiagnostics();
  expect(
    diagnostics,
    ts.formatDiagnosticsWithColorAndContext(diagnostics, {
      getCanonicalFileName: (file) => file,
      getCurrentDirectory: () => root,
      getNewLine: () => '\n',
    }),
  ).toEqual([]);
}, 30_000);

// In-memory negative fixtures: public source files are never changed on disk.
test.each(['thief', 'navigator', 'operator', 'saboteur'])(
  'detects an unauthorized %s active-envelope field',
  (role) => {
    let replaced = false;
    const errors = contractDiagnostics((source) => {
      const target = `readonly role: '${role}';`;
      expect(source).toContain(target);
      replaced = true;
      return source.replace(
        target,
        `${target} readonly internalSecret: string;`,
      );
    });
    expect(replaced).toBe(true);
    expect(
      errors.some((item) =>
        item.file?.fileName
          .replaceAll('\\', '/')
          .endsWith('/contracts.test.ts'),
      ),
    ).toBe(true);
  },
  30_000,
);
