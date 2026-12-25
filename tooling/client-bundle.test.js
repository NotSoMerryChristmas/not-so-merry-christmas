import { fileURLToPath, URL } from 'node:url';
import { readFileSync } from 'node:fs';
import { build } from 'vite';
import { expect, test, vi } from 'vitest';

const root = fileURLToPath(new URL('../packages/client/', import.meta.url));
const privateSource = readFileSync(
  new URL('../packages/server/src/maze.ts', import.meta.url),
  'utf8',
);
const privateRows = [...privateSource.matchAll(/'([#.DG]{21})'/gu)]
  .map((match) => match[1])
  .filter((row) => row.includes('.'));

function audit(chunks) {
  const modules = chunks.flatMap((chunk) => Object.keys(chunk.modules ?? {}));
  if (!modules.length) throw new Error('Empty module graph is not evidence');
  for (const id of modules) {
    const path = id.replaceAll('\\', '/');
    if (
      /\/packages\/server\//iu.test(path) ||
      /\/src\/testing\//u.test(path) ||
      /\.test\.[cm]?[jt]sx?(?:\?|$)/u.test(path)
    )
      throw new Error(`Private or test module in client: ${id}`);
  }
  for (const chunk of chunks) {
    const content = chunk.type === 'chunk' ? chunk.code : String(chunk.source);
    if (privateRows.some((row) => content.includes(row)))
      throw new Error('Private authored map row in client output');
    if (chunk.fileName.endsWith('.map'))
      throw new Error('Unexpected public source map');
  }
}

test('real production client graph and emitted assets exclude server/map/test data', async () => {
  expect(privateRows.length).toBeGreaterThan(10);
  // Build the actual production entry/config in memory: no fixture or mocked graph.
  // Vitest normally sets NODE_ENV=test; inspect production React resolution too.
  vi.stubEnv('NODE_ENV', 'production');
  let result;
  try {
    result = await build({
      root,
      mode: 'production',
      logLevel: 'silent',
      build: { write: false },
    });
  } finally {
    vi.unstubAllEnvs();
  }
  const outputs = Array.isArray(result) ? result : [result];
  const chunks = outputs.flatMap((output) => output.output);
  expect(chunks.some((chunk) => chunk.type === 'chunk' && chunk.isEntry)).toBe(
    true,
  );
  audit(chunks);
}, 60_000);

test('bundle oracle detects private imports and copied map data, while allowing public shared DTOs', () => {
  const safe = {
    type: 'chunk',
    fileName: 'app.js',
    modules: { '/repo/packages/shared/src/map.ts': {} },
    code: 'const tile = "floor";',
  };
  expect(() => audit([safe])).not.toThrow();
  for (const module of [
    '/repo/packages/server/src/match.ts',
    'C:\\repo\\packages\\server\\src\\maze.ts',
    '/repo/packages/server/src/testing/bots.ts',
  ])
    expect(() => audit([{ ...safe, modules: { [module]: {} } }])).toThrow(
      'Private or test module',
    );
  expect(() => audit([{ ...safe, code: JSON.stringify(privateRows) }])).toThrow(
    'Private authored map',
  );
  expect(() => audit([{ ...safe, fileName: 'app.js.map' }])).toThrow(
    'source map',
  );
  expect(() => audit([])).toThrow('Empty module graph');
});
