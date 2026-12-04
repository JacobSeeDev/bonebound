#!/usr/bin/env node
// Hook body: run the node --test suite and report failures.
// Triggered after any change to src/rules/*.js or tests/*.js.
// Prints a TAP failure summary (failing test names) so the agent sees
// exactly what broke; exits with the test runner's exit code.

import { spawnSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

const res = spawnSync(
  process.execPath,
  ['--test', 'tests/*.test.js'],
  { cwd: ROOT, encoding: 'utf8', timeout: 120_000 }
);

const out = (res.stdout || '') + (res.stderr || '');

// Summarize failures from the default spec reporter (✖) or TAP (not ok).
const failures = [];
const seen = new Set();
for (const line of out.split('\n')) {
  const m = line.match(/^✖ (.+?) \(/) || line.match(/^not ok \d+ - (.+)$/);
  if (m && !seen.has(m[1])) {
    seen.add(m[1]);
    failures.push(m[1]);
  }
}

if (res.status === 0) {
  console.log(`TESTS PASSED (node --test "tests/*.test.js")`);
  process.exit(0);
}

console.log('TESTS FAILED — node --test "tests/*.test.js" reported failures:');
if (failures.length) {
  for (const f of failures) console.log(`  FAIL: ${f}`);
} else {
  console.log('  (no failing test names parsed from TAP output; full output below)');
}
console.log('--- TAP output (tail) ---');
console.log(out.split('\n').slice(-40).join('\n'));
process.exit(res.status ?? 1);
