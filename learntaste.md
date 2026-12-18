---
name: learn-taste
description: End-of-session skill that collects the user's design corrections (explicit feedback, silent edits, repeated nudges, rejections, and confirmed non-obvious choices) and proposes exact, dated rules with reasons to save into Product design taste.md, a project DESIGN.md, or a lint/audit check. Propose-then-stop; never writes unapproved rules.
disable-model-invocation: true
---

# LEARN TASTE

## Turn design corrections into lasting, enforceable rules

Every correction the user makes is taste the agent did not have. If it is not recorded, the next session repeats the mistake. This skill does **one** thing: propose and (after explicit approval) write design rules or check candidates. It never edits application component code, and it never invents rules the user did not express.

## 0. Operating contract

### 0.1 Hard rules

1. **Only the user's taste.** Every candidate rule must trace to something the user actually said, edited, rejected, or confirmed. Never add a rule simply because it "seems like good practice."
2. **Never invent a why.** Use the user's stated reason in their own words. If none was given, propose one marked `*inferred*` and ask the user to confirm before writing. A wrong reason causes future agents to over-apply the rule.
3. **Propose, then stop.** Present the candidate table and write **only** what the user approves.
4. **A check beats a sentence.** If a violation can be detected mechanically in code (a banned CSS property, raw hex, forbidden font, low contrast, missing attribute), propose adding it to `scripts/audit-ui.mjs`, a linter rule, or a test — alongside a one-line rule explaining why.
5. **Write for a fresh agent.** Never write *"like earlier"* or *"that card."* Name the component class, exact property/value/token, and exception scope.

### 0.2 Decision precedence

Follow the canonical order in `README.md`:

1. Higher-priority system, platform, safety and legal requirements.
2. Explicit user instructions for this task (an override applies only to its stated scope).
3. Verified product, operational, security and accessibility requirements.
4. Existing project's intentional architecture, contracts and design system, unless defective, insecure or a redesign is requested.
5. These skills (`Product design taste.md` for global visual defaults; project `DESIGN.md` for project-only visual rules).
6. Language, framework and ecosystem conventions, only where none of the above supplies a decision.

## 1. Collect corrections

Scan the current conversation (and any named earlier transcript/diff if available) for all five signals:

| Signal | Example | What it captures |
| --- | --- | --- |
| **Explicit correction** | *"No left-border cards"* | Direct rule, often with the reason |
| **Silent edit** | User changed `padding: 32px` → `0.2rem` in a file you wrote | Your default was wrong; their value is the target |
| **Repeated nudge** | *"Tighter."* → *"Still too wide."* → *"Good."* | Record the final value, not the steps |
| **Revert or rejection** | *"Undo that"*, picking B over A, deleting an element | What not to do (reason usually needs confirmation) |
| **Confirmed non-obvious choice** | *"Yes, keep subtle flat tints in dark mode"* | Choice a fresh agent would otherwise get wrong |

Skip functional bugs, one-off content edits (*"change the title to Pricing"*), and misunderstood requirements that are not visual taste.

**Completion criterion:** every relevant turn and user diff has been checked, and each taste signal has an exact source quote or diff.

## 2. Filter each correction

Ask in order:

1. **Would a fresh agent building a *different* component make the same mistake?**
   - If **no** (one-off screen tweak) → mark **Skipped** (with 1-line reason so the user can override).
2. **Does an existing rule already cover it?** (Check `Product design taste.md`, `README.md`, `scripts/audit-ui.mjs`, and any repo `DESIGN.md`.)
   - **Yes, same rule:** the rule failed because it was too vague or buried. Propose **rewriting it stricter** (add a number, exact CSS property, or `NEVER` + move to the quick-reference contract) instead of adding a duplicate.
   - **Yes, contradicts:** mark **Conflict**; show both and let the user choose.
3. **Can it be caught mechanically in code?**
   - If **yes** → mark **Check candidate** (propose a rule in `scripts/audit-ui.mjs` or project linter) plus a one-line rule.
4. **Global or project-only?**
   - If the user did not state that it applies to *all* projects, default to **project-only** (`DESIGN.md`) and confirm before adding it globally to `Product design taste.md`.

## 3. Generalize to the right level

Choose the narrowest level that would have prevented the mistake on a different component:

| Level | Example | Verdict |
| --- | --- | --- |
| **Instance** | *"The pricing card has no left border"* | Too narrow — misses every other card |
| **Class** | *"Never put colored `border-left` accent bars on callouts, cards, or content blocks"* | **Right level** |
| **Universal** | *"Never use borders anywhere"* | Too broad — breaks inputs, tables, focus rings |

Write rules using `MUST` / `NEVER` with exact values or tokens; avoid vague words like *"try to"* or *"avoid"* unless the user phrased it as a soft preference.

**Self-test:** read only the rule and its `why`, then picture the original prompt. Could a fresh agent still produce the rejected output? If yes, add the missing number, property, or exception.

## 4. Entry format

Record each approved rule with the date and original quote in an HTML comment so future conflicts show which rule is newer:

```md
- **Default corner radius is `0–4px` on buttons, inputs, and containers; never pill-shaped (`9999px`) unless explicitly requested.**
  Why: keeps components sharp and avoids generic SaaS pill styling.
  <!-- 2026-12-17: user selected 0-4px corners, never pills -->
```

## 5. Required output (propose, then stop)

### Rules to add or rewrite

| # | Action | Source quote / diff | Proposed rule | Why | Target file › section |
| --- | --- | --- | --- | --- | --- |
| 1 | Add / Rewrite | `"..."` | Exact rule | User reason or `*inferred:* ...` | `Product design taste.md › §1.2` |

### Needs your answer

One line per `*inferred*` reason, ambiguous scope (global vs. project), or generalization-level question, with your recommendation.

### Conflicts

Existing rule, new correction, and recommended resolution (omit if empty).

### Check candidates

Each mechanical rule to add to `scripts/audit-ui.mjs` or the project linter, with what it flags (omit if empty).

### Skipped

One line per skipped item and why (omit if empty).

Close with: ***"Reply `write all` or `write 1, 3` (plus answers above) and I will apply only those."***

If there were no taste corrections in the session, say so in one line and stop.

## 6. Write on approval & `prune` mode

- **On approval (`write all` / `write 1, 3`):** apply only the approved edits, show the diff, and run `node scripts/check-skills.mjs` (and `node scripts/audit-ui.mjs` if a check was added — report flagged counts in existing code without modifying component files).
- **Prune mode (`learn-taste prune`):** read `Product design taste.md` (and any project `DESIGN.md`), propose merges for duplicates, resolutions for contradictions, and stricter wording for vague rules. Follow the same propose-then-stop rule.
