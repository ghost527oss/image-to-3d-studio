# Tasks

`[x]` done and verified, `[ ]` not done, `[~]` done locally, not yet verified on GitHub Actions.

## Step 1: connection proof (placeholder model)

- [x] 1.1 Decision schema (F1.1)
- [x] 1.2 Validation and edit logic (F1.2)
- [x] 1.3 Geometry builder, outward faces checked by signed volume (F2.1)
- [x] 1.4 Cameras, grid capture, measure, GLB export (F2.2)
- [x] 1.5 Black-and-white studio page (F2.3)
- [x] 1.6 Round runner (F3.1)
- [x] 1.7 Local replay: rounds 0, 1, 4 accepted; rounds 2, 3 rejected with readable errors
- [x] 1.8 Khronos validator: 0 errors, 0 warnings on exported GLBs
- [x] 1.9 Docs: README, REQUIREMENTS, PLAN, TASKS, PROTOCOL
- [x] 1.10 Workflow file written and parsed (F3.2)
- [x] 1.11 Create the empty public GitHub repo (you created it; the session token could not)
- [x] 1.12 Push, and confirm Actions reproduces the same accept/reject results and commits `renders/` (run 49351329438: rounds 0, 1, 4 accepted; 2, 3 rejected)
- [x] 1.13 Confirm a push made by Actions does not start another run (only one run exists)

## Step 2: reference photo and human base (not started)

- [ ] 2.1 Upload photos to `reference/`
- [ ] 2.2 MediaPipe landmarks on photo and render (CPU, headless)
- [ ] 2.3 MakeHuman base mesh and slider parameters in `model.json`
- [ ] 2.4 `measure.json` gains landmark error and silhouette match

## Step 3: automatic fitting (not started)

- [ ] 3.1 Optimizer over sliders, no AI calls
- [ ] 3.2 Pages-hosted studio

## Step 4: kiro-as-brain rounds on a real photo (not started)

## Step 5: Gemini adapter (not started, needs your approval and the Phase 3 gate)
