import { expect, test, vi } from 'vitest';
import { withAudio, createAudioSession } from './session.js';
import type { RoomClient } from '../room/client.js';
test('decorator binds disable token and removal ID through the existing confirmation owner', async () => {
  const disable = vi.fn(async () => ({ ok: true as const })),
    removeTrap = vi.fn(async () => ({ ok: true as const }));
  const session = createAudioSession({ play: vi.fn(), reset: vi.fn() });
  const action = vi.spyOn(session, 'action');
  const client = withAudio(
    { disable, removeTrap } as unknown as RoomClient,
    session,
  );
  await client.disable('NE', 'original-token');
  await client.removeTrap('authorized-id');
  expect(disable).toHaveBeenCalledExactlyOnceWith('NE', 'original-token');
  expect(removeTrap).toHaveBeenCalledExactlyOnceWith('authorized-id');
  expect(action.mock.calls.map(([kind, , id]) => [kind, id])).toEqual([
    ['disable', undefined],
    ['remove', 'authorized-id'],
  ]);
});
