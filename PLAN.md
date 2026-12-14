# Plan

Current Product Build Phase: **Phase 1** (wireframe UI, mock brain, no live AI).

Source files carry `@node: Fx.y` tags that match the IDs below.

## F1 Decision protocol

### F1.1 Decision schema
- Files: `schema/brain.schema.json`
- Inputs: a `brain/round-NNN.json` file
- Outputs: pass/fail with errors
- Invariants: only the listed ops (`set`, `add`, `lock`, `unlock`, `insert_slice`, `remove_slice`); params match `<part>.sides` or `<part>.slices.<i>.<y|w|d|twist>`; no unknown fields.
- verify: replay `brain/round-003.json` (bad param name), expect rejection with one readable error.

### F1.2 Validation and edit application
- Files: `pipeline/protocol.mjs`
- Inputs: decision, current model, run state, `config.json`
- Outputs: `{ ok, errors, model, applied }`
- Invariants: no model change on any error; locked parts cannot be edited; slice `y` strictly increasing; values inside `config.json` limits; `based_on` is the latest accepted round.
- verify: replay `round-002.json` (edits a locked part), expect rejection.

## F2 Studio

### F2.1 Geometry
- Files: `studio/build-model.js`
- Inputs: `model.json`
- Outputs: three.js group, one mesh per part, closed, outward-facing
- Invariants: signed volume of every part is greater than 0.
- verify: `measure.json` reports positive `signed_volume` for every part.

### F2.2 Cameras, capture, measure, export
- Files: `studio/studio.js`
- Inputs: model, views, modes
- Outputs: labeled grid PNG, measurement object, GLB bytes
- Invariants: ortho cameras for the six flat views; every tile labeled with view, mode, and scale.
- verify: round 0 produces a 1536x1536 `grid.png` with 16 tiles; GLB passes the Khronos validator with 0 errors.

### F2.3 Page
- Files: `studio/index.html`, `studio/main.js`
- Outputs: black-and-white page with view buttons, Capture Grid, Measure, Export .glb, Load JSON; `window.studio` API for the runner.
- verify: runner loads the page headless with zero console errors.

## F3 Automation

### F3.1 Round runner
- Files: `pipeline/run-round.mjs`
- Inputs: pending `brain/round-NNN.json` (no `status.json` yet)
- Outputs: `renders/round-NNN/*`, updated `model/model.json` only on success
- Invariants: rejections write `status.json` and exit 0; infrastructure failures write `status.json` and exit 1.
- verify: `rm -rf renders && node pipeline/run-round.mjs` accepts rounds 0, 1, 4 and rejects 2, 3.

### F3.2 GitHub workflow
- Files: `.github/workflows/sculpt.yml`
- Inputs: push touching `brain/**`, or manual dispatch
- Outputs: committed results
- Invariants: `concurrency` group `sculpt`; commits made with `GITHUB_TOKEN` do not retrigger it.
- verify: push `brain/` files, then confirm Actions committed `renders/round-*` with expected accept/reject results.

## Brain adapter

| Value of `author` | Meaning | Phase |
|---|---|---|
| `kiro` | Decision files written by Kiro in chat and pushed | 1 now |
| `mock` | Fixed sample decisions | 1 |
| `gemini` | API call inside the workflow | 3 |
