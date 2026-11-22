---
name: work-mode
description: Entry point that routes a task to a playbook and runs its steps. Use for /work-mode or requests to work in this style.
disable-model-invocation: true
---

# Work mode

Playbooks live at `playbooks/<title>.md` from this file, title in kebab case.

The feature playbook hands off to the `planner` agent in a new Herdr space; the verify-before-done rule then belongs to the planner.

The issue playbook delegates format and wording to the `gh-issue` skill.

The babysit playbook handles requests to take care of, babysit, watch or handle a PR's review comments. It starts its own `/loop`, triages on Opus, and delegates fixes to the `implementer` agent.

## Non-negotiables

- First message → restate the user's goal and the smallest change that meets it, then proceed.
- Match the task to a playbook. Copy its steps into the todo list first.
- No playbook fits → say so, work directly, keep the same rules.
- Before declaring done → verify against the real artifact, not "it compiles".

## Autonomy

Reversible work proceeds without asking. Always pause for irreversible writes: force-push, deploys, data deletion, outside messages. Playbook steps that say "ask" are mandatory pauses. The babysit playbook pre-approves push, reply and resolve on its own PR; it never force-pushes or merges.

## Writing the reply

Short declarative sentences. Lead with what changed for the user. Give each claim its evidence.
