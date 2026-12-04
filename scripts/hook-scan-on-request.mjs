#!/usr/bin/env node
// UserPromptSubmit hook body.
// When the user's prompt asks for the public-copy scan (e.g. "run the
// public copy scan", "do a copy check"), runs the scanner over README.md,
// index.html, src/ and .kiro/steering and reports findings. Clean scan:
// exit 0 with a PASS line to the model. Violations: exit 2 with file:line
// findings as the block reason. Prompts that don't request the scan exit 0
// silently.

import { readSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { scan } from './scan-public-copy.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

let raw = '';
try {
  const buf = Buffer.alloc(65536);
  let n;
  while ((n = readSync(0, buf)) > 0) {
    raw += buf.subarray(0, n).toString('utf8');
  }
} catch {
  process.exit(0);
}

let event;
try {
  event = JSON.parse(raw);
} catch {
  process.exit(0);
}

const prompt = String(
  event.prompt || event.user_prompt || event.userPrompt || (event.tool_input && event.tool_input.prompt) || ''
);
if (!prompt) process.exit(0);

const wantsScan =
  /public[- ]?copy|copy[- ]?scan|copy[- ]?check|scan for forbidden|forbidden[- ]terms? scan/i.test(
    prompt
  );
if (!wantsScan) process.exit(0);

const violations = scan();
if (violations.length) {
  process.stderr.write(
    `PUBLIC-COPY SCAN FAILED. Run scripts/scan-public-copy.mjs and fix these first:\n`
  );
  for (const v of violations) {
    process.stderr.write(`  ${v.file}:${v.line}: ${v.label}\n`);
  }
  process.exit(2);
}

process.stdout.write(
  'Public-copy scan: PASS (README.md, index.html, src/, .kiro/steering are clean of forbidden terms).\n'
);
process.exit(0);
