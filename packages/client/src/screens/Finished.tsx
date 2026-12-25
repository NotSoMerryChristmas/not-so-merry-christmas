import type { MatchFinished, Role } from '@nsmc/shared';
import { useEffect, useRef } from 'react';
import { ROLE_NAMES } from './Match.js';

interface Props {
  readonly result: MatchFinished;
  readonly role: Role | null;
  readonly leaving: boolean;
  readonly onLeave: () => void;
}

export function Finished({ result, role, leaving, onLeave }: Props) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  const heistWon = result.winner === 'heist';
  const won = role === null ? null : (role === 'saboteur') !== heistWon;

  return (
    <section aria-labelledby="result-title">
      <h2 id="result-title" ref={heading} tabIndex={-1}>
        {won === null ? 'Match over' : won ? 'You won!' : 'You lost'}
      </h2>
      <p>
        {heistWon
          ? 'The Thief reached the golden gift. The heist team wins.'
          : 'Time ran out. The Saboteur wins.'}
      </p>
      {role && <p>You played the {ROLE_NAMES[role]}.</p>}
      <button
        type="button"
        className="secondary"
        aria-disabled={leaving}
        onClick={onLeave}
      >
        {leaving ? 'Leaving…' : 'Back to menu'}
      </button>
    </section>
  );
}
