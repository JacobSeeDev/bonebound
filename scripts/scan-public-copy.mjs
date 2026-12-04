#!/usr/bin/env node
// Public-copy scanner for Bonebound.
// Scans README.md, index.html, src/** and .kiro/steering/** for forbidden
// public-facing terms (AI vendor/model names, "voice" as a control claim,
// "no loading screens" claims, the old "Bellwick" name) and exits 1 with
// file:line for every hit, or exits 0 when clean.
//
// .kiro/steering/public-copy.md is excluded: it is the rule that defines the
// forbidden terms, so it necessarily contains them.

import { readFileSync, readdirSync, statSync, existsSync, realpathSync as realpath } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

const VENDOR_TERMS = [
  'openai', 'chatgpt', 'gpt-4', 'gpt-5', 'anthropic', 'claude',
  'gemini', 'deepmind', 'copilot', 'xai', 'grok', 'mistral',
  'deepseek', 'llama', 'qwen', 'kimi', 'perplexity',
];

const PHRASE_TERMS = [
  { re: /\bno\s+loading\s+screens?\b/i, label: '"no loading screens" claim' },
  { re: /\bbellwick\b/i, label: '"Bellwick" (old project name)' },
];

const VOICE_CONTROL = /\bvoice[\s-]*(control|command|controlled)|controlled\s+by\s+voice\b/i;

function gatherFiles() {
  const files = [];
  for (const f of ['README.md', 'index.html']) {
    const p = join(ROOT, f);
    if (existsSync(p)) files.push(p);
  }
  for (const dir of ['src', join('.kiro', 'steering')]) {
    const abs = join(ROOT, dir);
    if (!existsSync(abs)) continue;
    files.push(...walk(abs));
  }
  return files;
}

function walk(dir) {
  const out = [];
  for (const entry of readdirSync(dir)) {
    const p = join(dir, entry);
    if (statSync(p).isDirectory()) {
      if (entry === 'node_modules' || entry === '.git') continue;
      out.push(...walk(p));
    } else {
      out.push(p);
    }
  }
  return out;
}

function isTextFile(path) {
  return /\.(js|mjs|cjs|json|html|md|css|txt)$/.test(path) || /README|index\.html$/.test(path);
}

export function scan() {
  const violations = [];
  const files = gatherFiles().filter(
    (p) => isTextFile(p) && relative(ROOT, p) !== join('.kiro', 'steering', 'public-copy.md')
  );

  for (const abs of files) {
    const rel = relative(ROOT, abs);
    const lines = readFileSync(abs, 'utf8').split('\n');
    lines.forEach((line, i) => {
      const lineno = i + 1;
      for (const term of VENDOR_TERMS) {
        const re = new RegExp(`\\b${term.replace(/[-]/g, '[- ]?')}\\b`, 'i');
        const m = line.match(re);
        if (m) violations.push({ file: rel, line: lineno, term: m[0], label: `AI vendor/model name "${m[0]}"` });
      }
      for (const t of PHRASE_TERMS) {
        const m = line.match(t.re);
        if (m) violations.push({ file: rel, line: lineno, term: m[0], label: t.label });
      }
      const vm = line.match(/\bvoice\b/i);
      if (vm) {
        const isControl = VOICE_CONTROL.test(line);
        violations.push({
          file: rel,
          line: lineno,
          term: 'voice',
          label: isControl
            ? '"voice" used as a control-scheme claim (must be "direct control")'
            : '"voice" (verify context; never describe the control scheme as "voice")',
        });
      }
    });
  }
  return violations;
}

// Run as CLI, importable as a module otherwise.
if (process.argv[1] && fileURLToPath(import.meta.url) === realpath(process.argv[1])) {
  const violations = scan();
  if (violations.length) {
    console.error('PUBLIC-COPY SCAN FAILED — forbidden terms found:');
    for (const v of violations) {
      console.error(`  ${v.file}:${v.line}: ${v.label}`);
    }
    process.exit(1);
  }
  console.log('Public-copy scan: PASS (no forbidden terms in README.md, index.html, src/, .kiro/steering)');
  process.exit(0);
}
