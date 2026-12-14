# image-to-3d-studio

A loop that builds a 3D model one measured step at a time.

A **brain** (Kiro now, Gemini later) writes a small JSON decision file. **GitHub Actions** validates it, edits the model, renders a labeled contact sheet from many camera angles, measures the result, exports a `.glb`, and commits everything back. The brain reads the numbers and the image, then writes the next decision.

```
brain/round-NNN.json  ──push──▶  GitHub Actions  ──commit──▶  renders/round-NNN/
   (decision)                    validate → edit → render        grid.png  measure.json
                                 → measure → export              model.glb status.json
        ▲                                                              │
        └──────────────────────── brain reads ◀────────────────────────┘
```

## Folders

| Folder | Purpose | Written by |
|---|---|---|
| `reference/` | Photos of the subject | you |
| `brain/` | One decision file per round | the brain |
| `renders/round-NNN/` | `grid.png`, `measure.json`, `model.glb`, `model.json`, `status.json` | Actions |
| `model/model.json` | Current model state | Actions only |
| `schema/brain.schema.json` | Strict rules for decision files | project |
| `pipeline/` | Validation, edit logic, round runner | project |
| `studio/` | The browser page and engine (three.js) | project |
| `docs/PROTOCOL.md` | Exact file formats | project |

## Run a round locally

```bash
npm ci
npx playwright install chromium
node pipeline/run-round.mjs        # processes every brain/round-NNN.json without a status.json
```

## Documents

- [REQUIREMENTS.md](REQUIREMENTS.md): what the system must do
- [PLAN.md](PLAN.md): components, nodes, and how each is verified
- [TASKS.md](TASKS.md): step-by-step task list with status
- [docs/PROTOCOL.md](docs/PROTOCOL.md): decision and status file formats

## Current state

Step 1 (connection proof) with a placeholder gray model. No reference photo, human mesh, measurement against a photo, or live AI yet. See TASKS.md.
