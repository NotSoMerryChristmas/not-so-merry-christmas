import * as shared from '@nsmc/shared';
import { expect, test } from 'vitest';

test('resolves and loads the shared TypeScript workspace package', () => {
  expect(import.meta.resolve('@nsmc/shared')).toBe(
    new URL('../../shared/src/index.ts', import.meta.url).href,
  );
  expect(shared).toBeDefined();
});
