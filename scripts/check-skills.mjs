#!/usr/bin/env node
// Validates all skill Markdown files, README registry, links, tables, headings,
// precedence alignment, evals schema, and rubric math. Zero external dependencies.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const errors = [];

const fail = (msg) => errors.push(msg);

const mdFiles = fs
  .readdirSync(ROOT)
  .filter((f) => f.endsWith('.md'))
  .sort();

const readmePath = path.join(ROOT, 'README.md');
const readmeText = fs.readFileSync(readmePath, 'utf8');

for (const file of mdFiles) {
  const full = path.join(ROOT, file);
  const text = fs.readFileSync(full, 'utf8');
  const lines = text.split(/\r?\n/);

  let bodyStart = 0;
  if (file !== 'README.md') {
    if (lines[0] !== '---') {
      fail(`${file}:1 missing opening YAML frontmatter delimiter`);
    } else {
      const end = lines.indexOf('---', 1);
      if (end === -1 || end > 12) {
        fail(`${file}: missing closing YAML frontmatter delimiter`);
      } else {
        const fm = lines.slice(1, end).join('\n');
        if (!/^name:\s+[a-z0-9-]+$/m.test(fm)) {
          fail(`${file}: invalid or missing frontmatter 'name'`);
        }
        if (!/^description:\s+.{20,}$/m.test(fm)) {
          fail(`${file}: invalid or missing frontmatter 'description'`);
        }
        bodyStart = end + 1;
      }
    }

    if (!readmeText.includes(file)) {
      fail(`README.md: missing registry entry for '${file}'`);
    }
  }

  let h1Count = 0;
  let prevLevel = 0;
  let inCode = false;

  for (let i = bodyStart; i < lines.length; i++) {
    const line = lines[i];
    if (line.trim().startsWith('```')) {
      inCode = !inCode;
      continue;
    }
    if (inCode) continue;

    const m = line.match(/^(#{1,6})\s+(.+)$/);
    if (m) {
      const level = m[1].length;
      if (level === 1) h1Count++;
      if (prevLevel > 0 && level > prevLevel + 1) {
        fail(`${file}:${i + 1} skipped heading level H${prevLevel} -> H${level}: ${line}`);
      }
      prevLevel = level;
    }

    const withoutCode = line.replace(/`[^`]*`/g, '');
    if (withoutCode.includes('`')) {
      fail(`${file}:${i + 1} unmatched backtick`);
    }
    if (
      withoutCode.includes('|') &&
      !(line.trim().startsWith('|') && line.trim().endsWith('|'))
    ) {
      fail(`${file}:${i + 1} unformatted pipe line outside Markdown table`);
    }
  }

  if (inCode) fail(`${file}: unclosed fenced code block`);
  if (h1Count !== 1) fail(`${file}: expected exactly 1 H1, found ${h1Count}`);

  // Validate Markdown tables
  let i = 0;
  while (i < lines.length) {
    if (lines[i].trim().startsWith('|') && lines[i].trim().endsWith('|')) {
      const start = i + 1;
      const block = [];
      while (i < lines.length && lines[i].trim().startsWith('|') && lines[i].trim().endsWith('|')) {
        block.push(lines[i].trim());
        i++;
      }
      if (block.length < 2 || !/^\|(\s*:?-{3,}:?\s*\|)+$/.test(block[1])) {
        fail(`${file}:${start} malformed table (missing separator row)`);
      } else {
        const expectedCols = block[0].split('|').length - 2;
        for (let r = 0; r < block.length; r++) {
          const cols = block[r].split('|').length - 2;
          if (cols !== expectedCols) {
            fail(`${file}:${start + r} table column count mismatch (${cols} vs ${expectedCols})`);
          }
        }
      }
    } else {
      i++;
    }
  }

  // Validate relative links
  for (const m of text.matchAll(/\[[^\]]+\]\(\.\/([^)#]+)\)/g)) {
    const target = path.join(ROOT, decodeURIComponent(m[1]));
    if (!fs.existsSync(target)) {
      fail(`${file}: broken relative link './${m[1]}'`);
    }
  }

  if (!/(decision|instruction) precedence/i.test(text)) {
    fail(`${file}: missing precedence section`);
  }

  for (const m of text.matchAll(/P4 [A-Za-z/ ]+/g)) {
    const label = m[0].trim();
    if (!label.startsWith('P4 Informational / Suggestion')) {
      fail(`${file}: non-canonical P4 label '${label}'`);
    }
  }

  if (/\bbehaviour\b/i.test(text)) {
    fail(`${file}: inconsistent UK spelling 'behaviour'`);
  }
}

// Check stale "no CSS Grid" wording in Product design taste.md
const pdt = fs.readFileSync(path.join(ROOT, 'Product design taste.md'), 'utf8');
if (/no CSS Grid|Do not use CSS Grid|Do not use "display: grid"/i.test(pdt)) {
  fail('Product design taste.md: stale CSS Grid ban still present');
}

// Check rubric weight sum and 4/5 floors in productcriticbenchmarking.md
const pcb = fs.readFileSync(path.join(ROOT, 'productcriticbenchmarking.md'), 'utf8');
const rubricRows = [...pcb.matchAll(/^\|\s*([^|]+?)\s*\|\s*(\d+)\s*\|\s*(\d+)\s*\|/gm)];
const weightSum = rubricRows.reduce((s, r) => s + Number(r[2]), 0);
const floorSum = rubricRows.reduce((s, r) => s + Number(r[3]), 0);
if (rubricRows.length !== 10 || weightSum !== 100 || floorSum !== 80) {
  fail(`productcriticbenchmarking.md: rubric mismatch (rows=${rubricRows.length}, weight=${weightSum}, floor=${floorSum})`);
}
for (const [, cat, w, fl] of rubricRows) {
  if (Number(fl) !== (Number(w) * 4) / 5) {
    fail(`productcriticbenchmarking.md: floor mismatch for '${cat}' (${fl} vs 0.8 * ${w})`);
  }
}

// Validate evals/cases.json if present
const evalsPath = path.join(ROOT, 'evals', 'cases.json');
if (fs.existsSync(evalsPath)) {
  try {
    const cases = JSON.parse(fs.readFileSync(evalsPath, 'utf8'));
    if (!Array.isArray(cases) || cases.length === 0) {
      fail('evals/cases.json: must be a non-empty array');
    } else {
      const seen = new Set();
      for (const c of cases) {
        if (!c.id || seen.has(c.id)) fail(`evals/cases.json: missing or duplicate id '${c.id}'`);
        seen.add(c.id);
        if (!c.skill || !c.prompt || !Array.isArray(c.expected) || !Array.isArray(c.forbidden)) {
          fail(`evals/cases.json: case '${c.id}' missing required fields (skill, prompt, expected, forbidden)`);
        }
        if (c.expected.length === 0 || c.forbidden.length === 0) {
          fail(`evals/cases.json: case '${c.id}' must list at least one expected and forbidden behavior`);
        }
      }
    }
  } catch (err) {
    fail(`evals/cases.json: invalid JSON (${err.message})`);
  }
} else {
  fail('evals/cases.json: missing');
}

if (errors.length > 0) {
  console.error(`check-skills failed (${errors.length} error(s)):`);
  for (const e of errors) console.error(`  - ${e}`);
  process.exit(1);
}

console.log(`check-skills OK: ${mdFiles.length} markdown files, rubric 100/80, evals valid.`);
