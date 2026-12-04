// Minion command state machine. Pure.
// Modes: 'follow' (default), 'attackTarget' (M3: hound seeks a foe),
// 'hold' (M3: stay put). follow is the only combat-free mode, so M2 scenes
// only ever read mode === 'follow' and steer to the leader.

export const COMMAND_MODES = ['follow', 'attackTarget', 'hold'];

export function createCommand() {
  return { mode: 'follow', targetId: null };
}

/**
 * Transition a command. 'attackTarget' requires a targetId; 'follow' and
 * 'hold' clear it. Unknown modes are rejected without mutating.
 */
export function setCommand(cmd, mode, targetId = null) {
  if (!COMMAND_MODES.includes(mode)) {
    return { ok: false, reason: 'unknown-mode', mode };
  }
  if (mode === 'attackTarget') {
    if (targetId == null) {
      return { ok: false, reason: 'needs-target', mode: cmd.mode };
    }
    cmd.mode = 'attackTarget';
    cmd.targetId = String(targetId);
    return { ok: true, mode: cmd.mode, targetId: cmd.targetId };
  }
  cmd.mode = mode;
  cmd.targetId = null;
  return { ok: true, mode: cmd.mode, targetId: null };
}

/** Drop any target and resume following (tap-on-empty-ground in M3). */
export function clearTarget(cmd) {
  cmd.mode = 'follow';
  cmd.targetId = null;
  return cmd;
}
