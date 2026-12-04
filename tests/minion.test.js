import { test } from 'node:test';
import assert from 'node:assert';
import { createCommand, setCommand, clearTarget, COMMAND_MODES } from '../src/rules/minion.js';

test('createCommand: default mode is follow with no target', () => {
  const cmd = createCommand();
  assert.equal(cmd.mode, 'follow');
  assert.equal(cmd.targetId, null);
});

test('setCommand: attackTarget stores a stringified target', () => {
  const cmd = createCommand();
  const res = setCommand(cmd, 'attackTarget', 42);
  assert.equal(res.ok, true);
  assert.equal(cmd.mode, 'attackTarget');
  assert.equal(cmd.targetId, '42');
});

test('setCommand: attackTarget without a target is rejected and leaves state', () => {
  const cmd = createCommand();
  setCommand(cmd, 'attackTarget', 7);
  const res = setCommand(cmd, 'attackTarget');
  assert.equal(res.ok, false);
  assert.equal(res.reason, 'needs-target');
  assert.equal(cmd.mode, 'attackTarget'); // unchanged
  assert.equal(cmd.targetId, '7');
});

test('setCommand: follow clears the target', () => {
  const cmd = createCommand();
  setCommand(cmd, 'attackTarget', 'enemy-1');
  const res = setCommand(cmd, 'follow');
  assert.equal(res.ok, true);
  assert.equal(cmd.mode, 'follow');
  assert.equal(cmd.targetId, null);
});

test('setCommand: hold keeps position semantics, clears target', () => {
  const cmd = createCommand();
  setCommand(cmd, 'attackTarget', 'enemy-1');
  const res = setCommand(cmd, 'hold');
  assert.equal(res.ok, true);
  assert.equal(cmd.mode, 'hold');
  assert.equal(cmd.targetId, null);
});

test('setCommand: unknown modes rejected without mutation', () => {
  const cmd = createCommand();
  setCommand(cmd, 'attackTarget', 'e1');
  const res = setCommand(cmd, 'flee');
  assert.equal(res.ok, false);
  assert.equal(res.reason, 'unknown-mode');
  assert.equal(cmd.mode, 'attackTarget');
  assert.equal(cmd.targetId, 'e1');
});

test('setCommand: every advertised mode is accepted (with a target where needed)', () => {
  const cmd = createCommand();
  for (const mode of COMMAND_MODES) {
    const res = setCommand(cmd, mode, 'target-x');
    assert.equal(res.ok, true, mode);
  }
});

test('clearTarget: returns to follow from any state', () => {
  const cmd = createCommand();
  setCommand(cmd, 'attackTarget', 'e1');
  clearTarget(cmd);
  assert.equal(cmd.mode, 'follow');
  assert.equal(cmd.targetId, null);

  setCommand(cmd, 'hold');
  clearTarget(cmd);
  assert.equal(cmd.mode, 'follow');
});
