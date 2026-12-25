# Factory canvas paint reduction (#56)

## Measurement

Baseline: current main before this change. In the existing Vitest adapter fixture,
one initial view, 30 POST_RENDER callbacks and ten equivalent cloned snapshots
produce **41 full paint calls per role** for Thief, Navigator and Saboteur.
The same deterministic workload after this change produces **1 per role**
(40 redundant paints eliminated, approximately 97.6% fewer calls). After the
initial view, a fully unchanged interval produces zero new paints.

This counts calls to the real adapter's paint boundary with mocked Phaser and
textures; it is not a CPU/FPS benchmark, a production-map GPU measurement or a
retest of four real browser tabs. Operator has no canvas. Actual four-player
device profiling remains necessary before claiming the observed slowdown solved.

## Changes and invariants

- POST_RENDER checks a small animation/facing stamp and cached visual/annotation
  keys. It does not repaint an unchanged view. Phaser automatic canvas clearing
  is disabled because the adapter owns clearing and pixels must persist.
- Snapshot visual keys include only role-authorized pixel inputs. Cooldown
  countdowns and nonvisual capacity values do not invalidate the canvas. Gate
  locked/open and trap disabled/active booleans do; full map redraw remains
  permitted when actual visual content changes, without introducing map caches.
- Movement still uses the existing 120/240 ms sprite phases and last horizontal
  facing. Reduced motion renders the idle frame. No interpolation or gameplay
  authority is added. No hidden map fields or retained Thief exploration are used.
- Hidden documents skip paints. Latest snapshots still replace input/state;
  changed views are cleared/hidden immediately. A later POST_RENDER in a visible
  document paints the latest state without replaying old animation frames.
- Null views synchronously erase pixels even while hidden. Role/match clearing,
  texture readiness and destroy retain existing lifecycle boundaries. Local
  annotation changes update their own key; repaint/clear cannot emit audio cues.

## Verification scope

Regressions cover the 30-frame/10-snapshot workload, three movement sprite paints,
reduced motion, hidden view replacement/clear, gate/trap boolean transitions,
annotation persistence and existing audio/input/lifecycle behavior. No backend,
assets, shared contracts or files owned by PRs #53/#54 change. Existing human
audio/multiplayer and physical-device verification gates remain open.

The optimization does not eliminate Phaser's own idle loop or eliminate every
full-map repaint during actual movement. Those are possible follow-ups only
after profiling; paint-call reduction alone does not establish total CPU savings.
