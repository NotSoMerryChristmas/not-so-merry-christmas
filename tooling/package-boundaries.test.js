import { ESLint } from 'eslint';
import { fileURLToPath, pathToFileURL, URL } from 'node:url';
import { beforeAll, describe, expect, test } from 'vitest';

const root = fileURLToPath(new URL('../', import.meta.url));
const eslint = new ESLint({ cwd: root });
const ruleId = 'workspace/dynamic-import-boundaries';

beforeAll(async () => {
  // Load ESLint/TypeScript configuration outside individual fixture timeouts.
  const config = await eslint.calculateConfigForFile(
    'packages/client/src/boundary-fixture.tsx',
  );
  expect(config.rules[ruleId][0]).toBe(2);
}, 30_000);

describe('dynamic package boundaries', () => {
  test.each([
    ['client', "void import('../../server/src/index.js');"],
    ['server', "void import('@nsmc/client');"],
    ['shared', "void import('@nsmc/client/src/index.js');"],
    ['shared', "void import('../../server/src/index.js');"],
    ['client', 'void import(`../../server/src/index.js`);'],
    ['client', "void import('../../' + 'server/src/index.js');"],
    ['client', "const target = '@nsmc/server'; void import(target);"],
    [
      'client',
      "const name = 'server'; void import(`../../${name}/src/index.js`);",
    ],
    ['client', "const target = '@nsmc/server'; void import(target as string);"],
    ['client', "void import('./../src/../../server/src/index.js?raw');"],
    ['client', "void import('@nsmc/shared/../server/src/index.js');"],
    [
      'client',
      'void import(' +
        JSON.stringify(
          pathToFileURL(
            fileURLToPath(
              new URL('../packages/server/src/index.ts', import.meta.url),
            ),
          ).href,
        ) +
        ');',
    ],
    ['client', 'declare const target: string; void import(target);'],
    [
      'client',
      "let target = './local.js'; target = '@nsmc/server'; void import(target);",
    ],
    ['client', 'const target = target; void import(target);'],
    [
      'client',
      'void import(' + JSON.stringify('..\\..\\server\\src\\index.js') + ');',
    ],
    [
      'client',
      'function load(target: string) { return import(target); } void load;',
    ],
    ['client', 'void import(123);'],
    ['client', "void import('data:text/javascript,export{}');"],
    ['client', "void import('./%2e%2e/%2e%2e/server/src/index.js');"],
    ['client', "void import('@nsmc/shared/%2e%2e/server/src/index.js');"],
    ['client', "void import('./invalid%escape.js');"],
    [
      'client',
      "const target = '@nsmc/shared'; target = '@nsmc/server'; void import(target);",
    ],
    [
      'client',
      "const target = '@nsmc/shared'; function change() { target = '@nsmc/server'; } void change; void import(target);",
    ],
    [
      'client',
      "const target = '@nsmc/shared'; [target] = ['@nsmc/server']; void import(target);",
    ],
    [
      'client',
      "const target = '@nsmc/shared'; target += '/unsafe'; void import(target);",
    ],
    [
      'client',
      "const original = '@nsmc/shared'; const target = original; original = '@nsmc/server'; void import(target);",
    ],
    [
      'client',
      "const target = '@nsmc/shared'; void import(target); target = '@nsmc/server';",
    ],
  ])('rejects %s: %s', async (owner, code) => {
    const [result] = await eslint.lintText(code, {
      filePath: `packages/${owner}/src/boundary-fixture.tsx`,
    });
    expect(result.messages.some((message) => message.ruleId === ruleId)).toBe(
      true,
    );
    expect(result.fatalErrorCount).toBe(0);
  });

  test.each([
    ['client', "void import('@nsmc/shared');"],
    ['server', "void import('@nsmc/shared');"],
    ['shared', "void import('./common.js');"],
    ['client', "void import('./local.js');"],
    ['client', "void import('../../shared/src/index.js');"],
    ['client', "const target = '@nsmc/shared'; void import(target);"],
    ['client', "const name = 'shared'; void import(`@nsmc/${name}`);"],
    ['client', "void import('./' + 'local.js');"],
    ['client', "void import('react');"],
    ['server', "void import('node:fs');"],
    ['client', "void import('./local%20module.js');"],
    ['client', "void import('./local.js?raw');"],
    ['client', "import '@nsmc/shared';"],
    ['client', "import './local.js';"],
    ['client', "const target = './local.js'; void import(target as string);"],
    [
      'client',
      "const original = '@nsmc/shared'; const target = original; void import(target);",
    ],
    [
      'client',
      "const target = '@nsmc/shared'; function inspect() { return target; } void inspect; void import(target);",
    ],
    [
      'client',
      "const target = '@nsmc/shared'; function change() { let target = '@nsmc/server'; const original = target; target = '@nsmc/client'; return original + target; } void change; void import(target);",
    ],
    [
      'client',
      "const name = 'server'; { const name = 'shared'; void import('@nsmc/' + name); } void name;",
    ],
  ])('allows %s: %s', async (owner, code) => {
    const [result] = await eslint.lintText(code, {
      filePath: `packages/${owner}/src/boundary-fixture.tsx`,
    });
    expect(result.messages).toEqual([]);
  });

  test.each(['js', 'jsx', 'mjs', 'cjs', 'ts', 'tsx', 'mts', 'cts'])(
    'enforces dynamic boundaries in .%s files',
    async (extension) => {
      const [result] = await eslint.lintText("void import('@nsmc/server');", {
        filePath: `packages/client/src/boundary-fixture.${extension}`,
      });
      expect(result.messages.some((message) => message.ruleId === ruleId)).toBe(
        true,
      );
    },
  );

  test('preserves existing static import restrictions', async () => {
    const [result] = await eslint.lintText("import '@nsmc/server';", {
      filePath: 'packages/client/src/boundary-fixture.ts',
    });
    expect(
      result.messages.some(
        (message) => message.ruleId === 'no-restricted-imports',
      ),
    ).toBe(true);
  });
});

describe('satisfies expressions', () => {
  test.each(['@nsmc/shared', './local.js', 'react', 'phaser'])(
    'allows literal and const targets for %s',
    async (target) => {
      for (const code of [
        `void import('${target}' satisfies string);`,
        `const target = '${target}' satisfies string; void import(target);`,
      ]) {
        const [result] = await eslint.lintText(code, {
          filePath: 'packages/client/src/satisfies-fixture.tsx',
        });
        expect(result.messages).toEqual([]);
      }
    },
  );
  test.each(['@nsmc/server', '../../server/src/index.js'])(
    'rejects literal and const targets for %s',
    async (target) => {
      for (const code of [
        `void import('${target}' satisfies string);`,
        `const target = '${target}' satisfies string; void import(target);`,
      ]) {
        const [result] = await eslint.lintText(code, {
          filePath: 'packages/client/src/satisfies-fixture.tsx',
        });
        expect(result.fatalErrorCount).toBe(0);
        expect(
          result.messages.some(
            (message) =>
              message.ruleId === ruleId && message.messageId === 'boundary',
          ),
        ).toBe(true);
      }
    },
  );
});

describe('real versus shadowed CommonJS require', () => {
  test.each([
    ['client', "const target = '@nsmc/server'; void require(target);"],
    ['server', "const target = '@nsmc/client'; void require(target);"],
    ['shared', "const target = '@nsmc/server'; void require(target);"],
    ['shared', "const target = '@nsmc/client'; void require(target);"],
    [
      'client',
      "const folder = 'server'; void require(`../../${folder}/src/index.js`);",
    ],
    ['client', 'function load(target) { return require(target); } void load;'],
    [
      'client',
      "let target = '@nsmc/shared'; target = '@nsmc/server'; void require(target);",
    ],
    ['client', 'void require();'],
  ])('rejects %s loader: %s', async (owner, code) => {
    const [result] = await eslint.lintText(code, {
      filePath: `packages/${owner}/src/require-fixture.cjs`,
    });
    expect(result.fatalErrorCount).toBe(0);
    expect(result.messages.some((message) => message.ruleId === ruleId)).toBe(
      true,
    );
  });

  test.each([
    "const target = '@nsmc/shared'; void require(target);",
    "const folder = 'shared'; void require(`@nsmc/${folder}`);",
    "const target = './local.js'; void require(target);",
    "const target = './%2e%2e/%2e%2e/server.js'; void require(target);",
    "const target = './local?module.js'; void require(target);",
    "function load(require) { return require('@nsmc/server'); } void load;",
    'function load(require, target) { return require(target); } void load;',
    "function load() { const require = (value) => value; return require('@nsmc/server'); } void load;",
    "function load() { function require(value) { return value; } return require('@nsmc/server'); } void load;",
    "function load(require) { return (() => require('@nsmc/server'))(); } void load;",
  ])('allows valid loader target or shadowed call: %s', async (code) => {
    const [result] = await eslint.lintText(code, {
      filePath: 'packages/client/src/require-fixture.cjs',
    });
    expect(result.messages).toEqual([]);
  });

  test('does not let one shadowed call hide a real loader in the same file', async () => {
    const [result] = await eslint.lintText(
      "function load(require) { return require('@nsmc/server'); } void load; const target = '@nsmc/server'; void require(target);",
      { filePath: 'packages/client/src/require-fixture.cjs' },
    );
    expect(result.fatalErrorCount).toBe(0);
    expect(
      result.messages.filter((message) => message.ruleId === ruleId),
    ).toHaveLength(1);
  });

  test('preserves imported local require bindings', async () => {
    const [result] = await eslint.lintText(
      "import require from './loader.js'; void require('@nsmc/server');",
      { filePath: 'packages/client/src/require-fixture.ts' },
    );
    expect(result.messages).toEqual([]);
  });

  test('supports satisfies targets in a real loader', async () => {
    for (const [target, forbidden] of [
      ['@nsmc/shared', false],
      ['@nsmc/server', true],
    ]) {
      const [result] = await eslint.lintText(
        `const target = '${target}' satisfies string; void require(target);`,
        { filePath: 'packages/client/src/require-fixture.cts' },
      );
      expect(result.fatalErrorCount).toBe(0);
      expect(result.messages.some((message) => message.ruleId === ruleId)).toBe(
        forbidden,
      );
    }
  });
});

const extensions = ['js', 'jsx', 'mjs', 'cjs', 'ts', 'tsx', 'mts', 'cts'];
const deniedImports = [
  ['client', '@nsmc/server'],
  ['server', '@nsmc/client'],
  ['shared', '@nsmc/client'],
  ['shared', '@nsmc/server'],
];

describe('static package boundaries across supported extensions', () => {
  test.each(
    extensions.flatMap((extension) =>
      ['client', 'server', 'shared'].map((owner) => [owner, extension]),
    ),
  )(
    'configures import and require boundaries for %s .%s',
    async (owner, extension) => {
      const config = await eslint.calculateConfigForFile(
        `packages/${owner}/src/boundary-fixture.${extension}`,
      );
      expect(config.rules['no-restricted-imports'][0]).toBe(2);
      expect(config.rules[ruleId][0]).toBe(2);
    },
  );

  // .cjs keeps CommonJS parsing; do not enable invalid ESM syntax just for tests.
  test.each(
    extensions
      .filter((extension) => extension !== 'cjs')
      .flatMap((extension) =>
        deniedImports.map(([owner, target]) => [owner, extension, target]),
      ),
  )('rejects %s .%s static import of %s', async (owner, extension, target) => {
    const [result] = await eslint.lintText(`import '${target}';`, {
      filePath: `packages/${owner}/src/boundary-fixture.${extension}`,
    });
    expect(result.fatalErrorCount).toBe(0);
    expect(
      result.messages.some(
        (message) => message.ruleId === 'no-restricted-imports',
      ),
    ).toBe(true);
  });

  test.each(
    extensions.flatMap((extension) =>
      deniedImports.map(([owner, target]) => [owner, extension, target]),
    ),
  )('rejects %s .%s require of %s', async (owner, extension, target) => {
    const [result] = await eslint.lintText(
      `const dependency = require('${target}'); void dependency;`,
      { filePath: `packages/${owner}/src/boundary-fixture.${extension}` },
    );
    expect(result.fatalErrorCount).toBe(0);
    expect(result.messages.some((message) => message.ruleId === ruleId)).toBe(
      true,
    );
  });

  test.each(
    extensions.flatMap((extension) =>
      ['client', 'server', 'shared'].map((owner) => [owner, extension]),
    ),
  )('allows %s .%s shared/local dependencies', async (owner, extension) => {
    const code =
      extension === 'cjs'
        ? "const dependency = require('@nsmc/shared'); void dependency; require('./local.js');"
        : "import '@nsmc/shared'; import './local.js';";
    const [result] = await eslint.lintText(code, {
      filePath: `packages/${owner}/src/boundary-fixture.${extension}`,
    });
    expect(result.messages).toEqual([]);
  });
});
