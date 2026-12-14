# Requirements

Product goal: turn photos of a person into a 3D model (`.glb`) using only Gemini, GitHub, and free open-source code files in this repo. No paid services, no GPU, no external 3D services.

Build phases follow the project rule file: this repo is in **Phase 1** (black-and-white wireframe UI, mock brain only, no live AI calls).

## Functional

| ID | Requirement |
|---|---|
| R1 | A decision file in `brain/` is the only way to change the model. |
| R2 | Every decision is checked against `schema/brain.schema.json` before anything runs. An invalid decision changes nothing and writes `status.json` with readable errors. |
| R3 | Each decision is also checked against run state: round order, `based_on` pointing at the latest accepted round, round limit, part locks, value ranges, increasing slice heights. |
| R4 | An accepted round writes `grid.png`, `measure.json`, `model.glb`, `model.json`, and `status.json` into `renders/round-NNN/`, and updates `model/model.json`. |
| R5 | `grid.png` shows many fixed camera angles (orthographic front/back/left/right/top/bottom, perspective corners and high/low) in several render modes (clay, silhouette, edges), each tile labeled with view, mode, and scale. |
| R6 | `measure.json` reports numbers the brain can read without judging pixels: overall size, per-part bounds, triangle counts, signed volume. |
| R7 | A round whose mesh has inward-facing faces or whose `.glb` fails basic checks is rejected. |
| R8 | The `.glb` opens in a standard viewer and passes the Khronos glTF validator with 0 errors. |
| R9 | Parts can be locked. Edits to a locked part are rejected. |
| R10 | The same studio code runs in a browser page (manual use) and in headless Chromium (Actions). |

## Planned (later steps, not in step 1)

| ID | Requirement | Step |
|---|---|---|
| R11 | Reference photos in `reference/` are measured with MediaPipe landmarks and compared with the render. | 2 |
| R12 | A base human mesh (MakeHuman, CC0) with sliders replaces the placeholder. | 2 |
| R13 | An automatic fitting loop adjusts sliders to shrink landmark error, with no AI calls. | 3 |
| R14 | Pages-hosted studio page. | 3 |
| R15 | The brain adapter can be switched from Kiro (files pushed by hand) to Gemini (API call inside the workflow) without changing any other part. | 5 |

## Non-functional

| ID | Requirement |
|---|---|
| N1 | Runs on GitHub-hosted CPU runners. No GPU. |
| N2 | One workflow run at a time (`concurrency`), so rounds never overlap. |
| N3 | Hard cap on rounds (`config.json: max_rounds`). |
| N4 | Actions' own commits do not start new runs. |
| N5 | No API keys in the repo. Keys live only in GitHub Secrets, for later steps. |
| N6 | Low memory: three.js vendored (about 0.7 MB minified), no bundler, no watchers. |
| N7 | Only subjects who have agreed to be modeled. |

## Out of scope for now

Live Gemini calls, visual theming, materials, training a neural network, GPU services.
