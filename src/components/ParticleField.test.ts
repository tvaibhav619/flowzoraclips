import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALPHA_BUCKETS,
  DUST_TO_NODE_PARALLAX,
  FLOW_DAMPING,
  FLOW_FORCE,
  MIN_DUST_COUNT,
  REF_DUST_COUNT,
  REF_HEIGHT,
  REF_NODE_COUNT,
  REF_WIDTH,
  WRAP_MARGIN,
  buildField,
  computeCounts,
  mulberry32,
  quantizeAlpha,
  stepDust,
  stepNodes,
  stepParallax,
  twinkleAlpha,
  wrapCoord,
} from './ParticleField';

test('mulberry32 is deterministic and bounded in [0, 1)', () => {
  const a = mulberry32(123456);
  const b = mulberry32(123456);
  const c = mulberry32(654321);

  let differs = false;
  for (let i = 0; i < 100; i++) {
    const va = a();
    const vb = b();
    const vc = c();
    assert.equal(va, vb);
    assert.ok(va >= 0 && va < 1);
    if (va !== vc) differs = true;
  }
  assert.equal(differs, true);
});

test('computeCounts hits ~4800 dust and ~130 nodes at 1440x810 with floor 900 on phones', () => {
  const desktop = computeCounts(REF_WIDTH, REF_HEIGHT);
  assert.equal(desktop.dustCount, REF_DUST_COUNT);
  assert.equal(desktop.nodeCount, REF_NODE_COUNT);

  const tinyPhone = computeCounts(320, 480);
  assert.equal(tinyPhone.dustCount, MIN_DUST_COUNT);
  assert.ok(tinyPhone.nodeCount >= 36 && tinyPhone.nodeCount < desktop.nodeCount);
});

test('buildField produces deterministic dust & nodes with ~82% violet and ~18% orange', () => {
  const f1 = buildField(REF_WIDTH, REF_HEIGHT, 999);
  const f2 = buildField(REF_WIDTH, REF_HEIGHT, 999);
  assert.deepEqual(f1.dust[0], f2.dust[0]);
  assert.deepEqual(f1.nodes[0], f2.nodes[0]);
  assert.equal(f1.dust.length, REF_DUST_COUNT);
  assert.equal(f1.nodes.length, REF_NODE_COUNT);

  const violetCount = f1.dust.filter((p) => p.color === 0).length;
  const violetShare = violetCount / f1.dust.length;
  assert.ok(violetShare > 0.79 && violetShare < 0.85, `Expected ~82% violet, got ${(violetShare * 100).toFixed(1)}%`);

  const sizesValid = f1.dust.every((p) => p.size === 1 || p.size === 2);
  assert.equal(sizesValid, true);
});

test('quantizeAlpha buckets values cleanly into 0..7', () => {
  assert.equal(quantizeAlpha(-0.2), 0);
  assert.equal(quantizeAlpha(0), 0);
  assert.equal(quantizeAlpha(0.01), 0);
  assert.equal(quantizeAlpha(0.5), 4);
  assert.equal(quantizeAlpha(1), ALPHA_BUCKETS - 1);
  assert.equal(quantizeAlpha(2.5), ALPHA_BUCKETS - 1);
});

test('twinkleAlpha matches base * (0.62 + 0.38 * sin(t * rate + phase))', () => {
  const peak = twinkleAlpha(1, Math.PI / 2, 1, 0);
  const trough = twinkleAlpha(1, -Math.PI / 2, 1, 0);
  assert.ok(Math.abs(peak - 1.0) < 1e-9);
  assert.ok(Math.abs(trough - 0.24) < 1e-9);
});

test('stepDust applies standing-wave flow, damping, and stays bounded across many ticks', () => {
  const field = buildField(800, 600, 42);
  const firstBefore = { ...field.dust[0] };
  stepDust(field.dust, 800, 600, 1.0);
  const firstAfter = field.dust[0];
  assert.notEqual(firstAfter.x, firstBefore.x);
  assert.notEqual(firstAfter.y, firstBefore.y);

  // Theoretical max steady-state velocity per axis is FLOW_FORCE / (1 - FLOW_DAMPING) ~= 1.333
  const steadyMax = FLOW_FORCE / (1 - FLOW_DAMPING) + 0.1;
  for (let i = 0; i < 600; i++) {
    stepDust(field.dust, 800, 600, i * (1 / 60));
  }
  for (const p of field.dust) {
    assert.ok(Math.abs(p.vx) <= steadyMax, `vx ran away: ${p.vx}`);
    assert.ok(Math.abs(p.vy) <= steadyMax, `vy ran away: ${p.vy}`);
    assert.ok(p.x >= -WRAP_MARGIN && p.x <= 800 + WRAP_MARGIN);
    assert.ok(p.y >= -WRAP_MARGIN && p.y <= 600 + WRAP_MARGIN);
  }
});

test('wrapCoord and stepNodes wrap smoothly at 24px margin', () => {
  assert.equal(wrapCoord(-WRAP_MARGIN - 0.5, 500), 500 + WRAP_MARGIN);
  assert.equal(wrapCoord(500 + WRAP_MARGIN + 0.5, 500), -WRAP_MARGIN);
  assert.equal(wrapCoord(250, 500), 250);

  const nodes = [
    { x: 500 + WRAP_MARGIN - 0.1, y: 10, vx: 0.5, vy: 0, radius: 2, color: 0 as const, baseAlpha: 0.8, phase: 0, rate: 1 },
  ];
  stepNodes(nodes, 500, 400);
  assert.equal(nodes[0].x, -WRAP_MARGIN);
});

test('stepParallax eases smoothly and hard-zeros under prefers-reduced-motion', () => {
  const p = { x: 0, y: 0, targetX: 18, targetY: -18 };
  stepParallax(p, false);
  assert.ok(Math.abs(p.x - 18 * 0.045) < 1e-9);
  assert.ok(Math.abs(p.y - -18 * 0.045) < 1e-9);
  assert.equal(DUST_TO_NODE_PARALLAX, 1.9);

  stepParallax(p, true);
  assert.equal(p.x, 0);
  assert.equal(p.y, 0);
  assert.equal(p.targetX, 0);
  assert.equal(p.targetY, 0);
});
