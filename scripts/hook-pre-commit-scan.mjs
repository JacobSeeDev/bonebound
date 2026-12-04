#!/usr/bin/env node
// PreToolUse hook body (matcher: execute_bash).
// Reads the tool event JSON on stdin; when the shell command is a
// `git commit` (or `git * commit`), it first runs the public-copy scanner
// over README.md, index.html, src/ and .kiro/steering. If forbidden terms
// are found, exits 2 with file:line findings on stderr, which blocks the
// commit command. Otherwise exits 0 with no output and the commit proceeds.

import { spawnSync } from 'node:child_process';
import { readSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { scan } from './scan-public-copy.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

let raw = '';
try {
  raw = readStdin();
} catch {
  process.exit(0); // can't read event; don't block
}

let event;
try {
  event = JSON.parse(raw);
} catch {
  process.exit(0);
}

const cmd = extractCommand(event);
if (!cmd) process.exit(0);

// Match git commit (including `git -C path commit`, not `git commit --help`).
const isCommit = /\bgit\b[^\n|;&]*\bcommit\b/.test(cmd) && !/commit\s+--help/.test(cmd);
if (!isCommit) process.exit(0);

const violations = scan();
if (violations.length) {
  process.stderr.write(
    `BLOCKED: git commit refused. Public-copy scan found forbidden terms:\n`
  );
  for (const v of violations) {
    process.stderr.write(`  ${v.file}:${v.line}: ${v.label}\n`);
  }
  process.stderr.write(
    `Fix these, then commit. (Scanner: scripts/scan-public-copy.mjs)\n`
  );
  process.exit(2);
}

process.stdout.write('Public-copy scan passed; commit allowed.\n');
process.exit(0);

function readStdin() {
  const chunks = [];
  const buf = Buffer.alloc(65536);
  let n;
  // Synchronous read of all stdin.
  while ((n = readSync(0, buf)) > 0) {
    chunks.push(buf.subarray(0, n).toString('utf8'));
    if (chunks.join('').length > 1_000_000) break;
  }
  return chunks.join('');
}

function extractCommand(event) {
  const ti = event.tool_input || event.toolInput || {};
  if (typeof ti === 'string') return ti;
  for (const key of ['command', 'cmd', 'shell_command']) {
    if (typeof ti[key] === 'string') return ti[key];
  }
  const p = event.permission || {};
  if (typeof p.command === 'string') return p.command;
  return null;
}
