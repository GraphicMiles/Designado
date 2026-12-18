#!/usr/bin/env node
// Static anti-slop CSS/HTML/JSX/TSX checker and WCAG 2.1 contrast calculator
// aligned with Product design taste.md. Zero external dependencies.
//
// Usage:
//   node scripts/audit-ui.mjs <file-or-dir> [...] [--json]
//   node scripts/audit-ui.mjs --fg "#767676" --bg "#ffffff" [--large]

import fs from 'node:fs';
import path from 'node:path';

const EXTENSIONS = new Set(['.css', '.scss', '.html', '.htm', '.jsx', '.tsx', '.vue', '.svelte']);
const IGNORE_DIRS = new Set(['node_modules', 'dist', 'build', '.next', '.git', 'coverage']);

function parseColor(input) {
  const s = input.trim().toLowerCase();
  const hex = s.match(/^#([0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/);
  if (hex) {
    let h = hex[1];
    if (h.length === 3 || h.length === 4) {
      h = [...h].map((c) => c + c).join('');
    }
    const r = parseInt(h.slice(0, 2), 16);
    const g = parseInt(h.slice(2, 4), 16);
    const b = parseInt(h.slice(4, 6), 16);
    const a = h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1;
    return { r, g, b, a };
  }
  const rgb = s.match(
    /^rgba?\(\s*([\d.]+)\s*[, ]\s*([\d.]+)\s*[, ]\s*([\d.]+)(?:\s*[,/]\s*([\d.]+)%?)?\s*\)$/
  );
  if (rgb) {
    let a = rgb[4] !== undefined ? parseFloat(rgb[4]) : 1;
    if (s.includes('%') && rgb[4] !== undefined) a /= 100;
    return { r: parseFloat(rgb[1]), g: parseFloat(rgb[2]), b: parseFloat(rgb[3]), a };
  }
  throw new Error(`Unsupported color format: ${input} (use #hex or rgb/rgba)`);
}

function composite(fg, bg) {
  const a = fg.a;
  return {
    r: a * fg.r + (1 - a) * bg.r,
    g: a * fg.g + (1 - a) * bg.g,
    b: a * fg.b + (1 - a) * bg.b,
    a: 1,
  };
}

function luminance({ r, g, b }) {
  const lin = [r, g, b].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
}

function contrastRatio(fgStr, bgStr) {
  const bg = parseColor(bgStr);
  const fgRaw = parseColor(fgStr);
  const fg = fgRaw.a < 1 ? composite(fgRaw, bg) : fgRaw;
  const l1 = Math.max(luminance(fg), luminance(bg));
  const l2 = Math.min(luminance(fg), luminance(bg));
  return (l1 + 0.05) / (l2 + 0.05);
}

const RULES = [
  {
    id: 'no-accent-side-border',
    severity: 'error',
    section: '§1.2 / §9.2',
    regex: /border-(?:left|top|right)\s*:\s*([2-9]|\d{2,})px\s+solid/i,
    message: 'Thick side/top accent bar detected (never use as decorative callout stripe unless requested).',
  },
  {
    id: 'no-box-shadow',
    severity: 'warn',
    section: '§3 / §12.3',
    regex: /box-shadow\s*:\s*(?!none\b|0\b)/i,
    message: 'box-shadow detected (prohibited by default unless explicitly requested).',
  },
  {
    id: 'no-gradient',
    severity: 'warn',
    section: '§3 / §12.3',
    regex: /(?:linear|radial|conic)-gradient\s*\(/i,
    message: 'CSS gradient detected (prohibited by default unless explicitly requested).',
  },
  {
    id: 'no-backdrop-filter',
    severity: 'warn',
    section: '§3 / §12.3',
    regex: /backdrop-filter\s*:\s*(?!none\b)/i,
    message: 'backdrop-filter / glassmorphism detected (prohibited by default unless explicitly requested).',
  },
  {
    id: 'no-uppercase-eyebrow',
    severity: 'warn',
    section: '§5.3–5.4',
    regex: /text-transform\s*:\s*uppercase/i,
    message: 'text-transform: uppercase detected (eyebrows/uppercase clutter prohibited by default).',
  },
  {
    id: 'no-pill-radius',
    severity: 'warn',
    section: '§13.1',
    regex: /border-radius\s*:\s*(?:999\d*px|rounded-full)\b|\brounded-full\b/i,
    message: 'Pill/full border-radius detected (default is 0–4px; reserve circles strictly for avatars).',
  },
  {
    id: 'no-default-slop-fonts',
    severity: 'warn',
    section: '§5.1',
    regex: /['"](?:Space Grotesk|Inter)['"]/i,
    message: 'Space Grotesk or Inter detected (do not default to them; use Geist, Manrope, or Poppins unless requested/existing).',
  },
  {
    id: 'no-100vh',
    severity: 'error',
    section: '§18.4',
    regex: /(?:\b(?:min-|max-)?height\s*:\s*100vh\b|\bh-screen\b)/i,
    message: '100vh / h-screen breaks on mobile browser bars; use 100dvh (app shell) or 100svh (hero).',
  },
  {
    id: 'no-disable-zoom',
    severity: 'error',
    section: '§18.4',
    regex: /(?:user-scalable\s*=\s*no|maximum-scale\s*=\s*1(?:\.0+)?\b)/i,
    message: 'Viewport disables pinch zoom (a11y failure); set 16px input font instead.',
  },
  {
    id: 'no-transition-all',
    severity: 'error',
    section: '§19.2 / §21.3',
    regex: /transition\s*:\s*all\b|\btransition-all\b/i,
    message: 'transition: all animates unintended properties; list exact compositor properties.',
  },
  {
    id: 'no-ease-in-ui',
    severity: 'warn',
    section: '§19.2',
    regex: /\bease-in\b(?!-out)/i,
    message: 'ease-in feels sluggish on UI interactions; prefer ease-out.',
  },
  {
    id: 'no-break-all',
    severity: 'warn',
    section: '§18.4',
    regex: /word-break\s*:\s*break-all|\bbreak-all\b/i,
    message: 'word-break: break-all splits words mid-letter; prefer overflow-wrap: anywhere.',
  },
  {
    id: 'no-dashed-border',
    severity: 'warn',
    section: '§1.2 / §9.2',
    regex: /border(?:-(?:top|right|bottom|left))?\s*:[^;]*\bdashed\b|\bborder-dashed\b/i,
    message: 'Dashed border detected (avoid decorative/placeholder dashed frames unless requested).',
  },
  {
    id: 'no-positive-tabindex',
    severity: 'error',
    section: '§20',
    regex: /tabindex\s*=\s*["']?[1-9]\d*/i,
    message: 'Positive tabindex breaks keyboard order; use 0 or -1.',
  },
  {
    id: 'no-outline-none',
    severity: 'warn',
    section: '§20',
    regex: /outline\s*:\s*(?:none|0)\b/i,
    message: 'outline: none detected — confirm a visible :focus-visible replacement exists.',
  },
  {
    id: 'no-arbitrary-zindex',
    severity: 'warn',
    section: '§21.3',
    regex: /z-index\s*:\s*\d{4,}\b|\bz-\[\d+\]/i,
    message: 'Arbitrary high z-index detected; use a small fixed z-index scale.',
  },
];

function collectFiles(targets) {
  const out = [];
  for (const t of targets) {
    if (!fs.existsSync(t)) {
      console.error(`Path not found: ${t}`);
      process.exit(2);
    }
    const stat = fs.statSync(t);
    if (stat.isDirectory()) {
      for (const entry of fs.readdirSync(t, { withFileTypes: true })) {
        if (IGNORE_DIRS.has(entry.name)) continue;
        out.push(...collectFiles([path.join(t, entry.name)]));
      }
    } else if (EXTENSIONS.has(path.extname(t).toLowerCase())) {
      out.push(t);
    }
  }
  return out;
}

function scanFile(file) {
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
  const findings = [];
  let inHoverMedia = 0;
  let braceDepth = 0;
  const hoverMediaDepths = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/@media[^{]*hover\s*:\s*hover/i.test(line)) {
      hoverMediaDepths.push(braceDepth);
      inHoverMedia++;
    }
    for (const rule of RULES) {
      if (rule.regex.test(line)) {
        findings.push({
          file,
          line: i + 1,
          severity: rule.severity,
          id: rule.id,
          section: rule.section,
          message: rule.message,
          snippet: line.trim().slice(0, 120),
        });
      }
    }
    if (/:hover\b/.test(line) && !/hover\s*:\s*hover/.test(line) && inHoverMedia === 0) {
      findings.push({
        file,
        line: i + 1,
        severity: 'warn',
        id: 'ungated-hover',
        section: '§18.4',
        message: ':hover outside @media (hover: hover) and (pointer: fine) (sticks on touch devices).',
        snippet: line.trim().slice(0, 120),
      });
    }
    const opens = (line.match(/\{/g) || []).length;
    const closes = (line.match(/\}/g) || []).length;
    braceDepth += opens - closes;
    while (hoverMediaDepths.length > 0 && braceDepth <= hoverMediaDepths[hoverMediaDepths.length - 1]) {
      hoverMediaDepths.pop();
      inHoverMedia--;
    }
  }
  return findings;
}

const args = process.argv.slice(2);
const fgIdx = args.indexOf('--fg');
const bgIdx = args.indexOf('--bg');

if (fgIdx !== -1 || bgIdx !== -1) {
  if (fgIdx === -1 || bgIdx === -1 || !args[fgIdx + 1] || !args[bgIdx + 1]) {
    console.error('Usage: node scripts/audit-ui.mjs --fg "#hex" --bg "#hex" [--large]');
    process.exit(2);
  }
  const fg = args[fgIdx + 1];
  const bg = args[bgIdx + 1];
  const large = args.includes('--large');
  const ratio = contrastRatio(fg, bg);
  const floor = large ? 3.0 : 4.5;
  const pass = ratio >= floor;
  console.log(
    `${pass ? 'PASS' : 'FAIL'} contrast ${ratio.toFixed(2)}:1 (min ${floor.toFixed(1)}:1 ${large ? 'large/bold' : 'normal'}) — fg=${fg} bg=${bg}`
  );
  process.exit(pass ? 0 : 1);
}

const asJson = args.includes('--json');
const targets = args.filter((a) => !a.startsWith('--'));
if (targets.length === 0) {
  console.error('Usage: node scripts/audit-ui.mjs <file-or-dir> [...] [--json]');
  console.error('       node scripts/audit-ui.mjs --fg "#hex" --bg "#hex" [--large]');
  process.exit(2);
}

const files = collectFiles(targets);
const findings = files.flatMap(scanFile);
const errCount = findings.filter((f) => f.severity === 'error').length;
const warnCount = findings.filter((f) => f.severity === 'warn').length;

if (asJson) {
  console.log(JSON.stringify({ filesScanned: files.length, errors: errCount, warnings: warnCount, findings }, null, 2));
} else {
  console.log(`Scanned ${files.length} file(s): ${errCount} error(s), ${warnCount} warning(s).`);
  for (const f of findings) {
    console.log(`  [${f.severity.toUpperCase()}] ${f.file}:${f.line} (${f.id}, ${f.section}) ${f.message}`);
  }
}

process.exit(errCount > 0 ? 1 : 0);
