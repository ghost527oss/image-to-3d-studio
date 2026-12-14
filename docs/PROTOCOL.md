# Protocol: how the brain and GitHub Actions talk

Files only. The brain writes `brain/round-NNN.json`. Actions writes `renders/round-NNN/`.

## Round lifecycle

1. Brain pushes `brain/round-NNN.json`.
2. Workflow `sculpt` starts (one run at a time).
3. Runner picks every `brain/round-NNN.json` that has no `renders/round-NNN/status.json`, in order.
4. For each: parse, schema check, state check, apply edits, render, measure, export, GLB check.
5. Any failure before rendering: `status.json` with `ok: false`, model untouched. A rejected round number is used up. The next decision takes the next number and keeps `based_on` at the last accepted round.
6. Success: `model/model.json` is updated and `renders/round-NNN/` is complete.
7. Actions commits `model/` and `renders/`.

## Decision file

```json
{
  "round": 1,
  "author": "kiro",
  "based_on": "renders/round-000",
  "note": "free text, 500 chars max",
  "target_part": "body",
  "edits": [
    { "op": "set", "param": "body.slices.1.w", "value": 0.95 },
    { "op": "add", "param": "body.slices.2.twist", "delta": 15 },
    { "op": "lock", "part": "cap" },
    { "op": "unlock", "part": "cap" },
    { "op": "insert_slice", "part": "body", "at": 4, "slice": { "y": 2.0, "w": 0.35, "d": 0.28, "twist": 30 } },
    { "op": "remove_slice", "part": "body", "at": 4 }
  ],
  "fit": { "run": false },
  "render": { "views": ["front", "right"], "modes": ["clay", "silhouette"] },
  "stop": false
}
```

| Field | Rule |
|---|---|
| `round` | Equals the number in the file name. At most `max_rounds` in `config.json`. |
| `based_on` | `null` for round 0. Otherwise the folder of the latest accepted round. |
| `author` | `kiro`, `gemini`, `mock`, or `human`. |
| `edits` | Applied in order. Up to 60. A part locked earlier in the list blocks later edits to it. |
| `fit` | Accepted now. Reported as not executed until step 3. |
| `render` | Optional. Defaults from `config.json`. Views: front, back, left, right, top, bottom, front_45, back_45, left_45, right_45, high, low. Modes: clay, silhouette, edges. |
| `stop` | When true on an accepted round, later rounds are rejected. |

Parameter paths: `<part>.sides`, or `<part>.slices.<index>.<y|w|d|twist>`. Units are scene units, `twist` is degrees.

Limits are in `config.json`. Slice `y` values must increase within a part.

## Status file

```json
{
  "round": 1,
  "ok": true,
  "stop": false,
  "errors": [],
  "warnings": [],
  "author": "kiro",
  "outputs": { "grid": { "file": "grid.png", "columns": 4, "rows": 2, "tiles": [] }, "measure": { "file": "measure.json" }, "glb": { "file": "model.glb", "bytes": 4656 } },
  "applied_edits": ["set body.slices.1.w: 0.8 -> 0.95"],
  "locked_parts": ["cap"],
  "fit": { "requested": false, "executed": false }
}
```

A rejected round has `ok: false`, a non-empty `errors` array, and no `outputs`.

## Measurement file

`measure.json` holds overall width, height, depth, per-part bounds, triangle count, and signed volume. A negative or zero signed volume means inward-facing or degenerate faces, and the round is rejected. When a reference photo exists (step 2), error numbers against it are added here.

## Reading results

Read in this order: `status.json` (did it work), `measure.json` (numbers), `grid.png` (look).
