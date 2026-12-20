---
name: Phase Ledger
description: "Keep a short worktree-local task plan, findings and progress ledger across compaction, /clear, crashes or a fresh session. Use during a multi-step GridScalr phase."
---

# Phase Ledger

Context window is RAM; the filesystem is disk. The worker and conductor keep a
short ledger in the phase worktree so goals, constraints, decisions and verified
evidence survive compaction, a restart or a fresh child session.

## Files

Create `.planning/<phase>/` in the phase worktree. It is gitignored and **never
committed**. Keep the three files short working notes, not a handover copy.

- `task_plan.md` — goal, issue/acceptance criteria, scope and non-goals, hard
  constraints (including "do not change" boundaries), and the next step.
- `findings.md` — decisions with why, discovered facts, open questions, known
  risks and intended owner issue for out-of-scope findings.
- `progress.md` — what was done and in what order, verified commands with exit
  codes, tests/checks run and what is still pending. Keep evidence, not
  speculation.

## How to use it

1. At phase start, create the files before reading or editing code. Put the
   non-negotiable constraints and acceptance criteria in `task_plan.md`; a
   restriction that exists only in chat is the first thing compaction loses.
2. After each meaningful step (a module landed, a test run finished, a review
   round returned), update the ledger. Write what changed, the exact command and
   exit code, and the next step.
3. After compaction, `/clear`, a crash or a fresh session, read the three files
   plus `git status`/`git diff` before acting. Never guess from the summary.
4. At the end, summarize the ledger into the PR/handover and remove the local
   scratch files after merge. Keep secrets, customer data and raw file contents
   out of the ledger.

Delegation is optional; when a task is read-heavy or stalling, a fresh worker
session can resume from git plus the ledger instead of inheriting a long context.
