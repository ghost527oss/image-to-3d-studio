// Decision-file validation and edit application. Pure functions, no browser.
// @node: F1.2
import Ajv from 'ajv';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

export const pad = (n) => String(n).padStart(3, '0');
export const roundDir = (n) => `renders/round-${pad(n)}`;

export function loadJson(rel) {
  return JSON.parse(readFileSync(join(ROOT, rel), 'utf8'));
}

let validator;
function getValidator() {
  if (!validator) {
    const ajv = new Ajv({ allErrors: true, strict: false });
    validator = ajv.compile(loadJson('schema/brain.schema.json'));
  }
  return validator;
}

const PARAM_HINT = 'expected "<part>.sides" or "<part>.slices.<index>.<y|w|d|twist>"';
let editValidators;

/** One validator per edit variant, so an invalid edit reports only its own problems. */
function getEditValidators() {
  if (!editValidators) {
    const schema = loadJson('schema/brain.schema.json');
    const ajv = new Ajv({ allErrors: true, strict: false });
    editValidators = {};
    for (const variant of schema.properties.edits.items.oneOf) {
      const ops = variant.properties.op.enum ?? [variant.properties.op.const];
      const check = ajv.compile({ ...variant, definitions: schema.definitions });
      for (const op of ops) editValidators[op] = check;
    }
  }
  return editValidators;
}

function editErrors(edit, index) {
  const check = getEditValidators()[edit?.op];
  if (!check) {
    return [`schema: edit ${index} has unknown op "${edit?.op}" (allowed: ${Object.keys(getEditValidators()).join(', ')})`];
  }
  if (check(edit)) return [];
  return check.errors.map((e) => {
    const hint = e.keyword === 'pattern' && e.instancePath === '/param' ? `, ${PARAM_HINT}` : '';
    return `schema: edit ${index} (${edit.op}) ${e.instancePath || '(root)'} ${e.message}${hint}`;
  });
}

/** Schema check only. Returns an array of readable error strings. */
export function schemaErrors(decision) {
  const v = getValidator();
  if (v(decision)) return [];
  const general = v.errors
    .filter((e) => !e.instancePath.startsWith('/edits/'))
    .map((e) => `schema: ${e.instancePath || '(root)'} ${e.message}`);
  const perEdit = Array.isArray(decision?.edits)
    ? decision.edits.flatMap((e, i) => editErrors(e, i))
    : [];
  return [...general, ...perEdit];
}

/**
 * Checks a decision against run state.
 * state = { lastOk: number|null, stopped: boolean, fileRound: number }
 */
export function stateErrors(decision, state, config) {
  const errs = [];
  if (decision.round !== state.fileRound) {
    errs.push(`round ${decision.round} does not match file name round ${state.fileRound}`);
  }
  if (decision.round > config.max_rounds) {
    errs.push(`round ${decision.round} exceeds max_rounds ${config.max_rounds}`);
  }
  if (state.stopped) errs.push('session already stopped by an earlier decision (stop: true)');
  if (decision.round === 0) {
    if (decision.based_on !== null) errs.push('round 0 must have based_on null');
    if (state.lastOk !== null) errs.push('round 0 is only allowed before any accepted round');
  } else if (state.lastOk === null) {
    errs.push('no accepted round exists yet, start with round 0');
  } else {
    const expected = roundDir(state.lastOk);
    if (decision.based_on !== expected) {
      errs.push(`based_on must be ${expected} (latest accepted round), got ${decision.based_on}`);
    }
    if (decision.round <= state.lastOk) {
      errs.push(`round ${decision.round} is not newer than accepted round ${state.lastOk}`);
    }
  }
  return errs;
}

const num = (v) => typeof v === 'number' && Number.isFinite(v);

function checkRange(label, value, [lo, hi], errs) {
  if (!num(value) || value < lo || value > hi) {
    errs.push(`${label} = ${value} is outside [${lo}, ${hi}]`);
    return false;
  }
  return true;
}

function validatePart(part, limits, errs) {
  const where = `part ${part.id}`;
  checkRange(`${where}.sides`, part.sides, limits.sides, errs);
  if (!Number.isInteger(part.sides)) errs.push(`${where}.sides must be an integer`);
  if (part.slices.length < 2) errs.push(`${where} needs at least 2 slices`);
  if (part.slices.length > limits.max_slices) errs.push(`${where} has more than ${limits.max_slices} slices`);
  part.slices.forEach((s, i) => {
    checkRange(`${where}.slices.${i}.y`, s.y, limits.slice_y, errs);
    checkRange(`${where}.slices.${i}.w`, s.w, limits.slice_w, errs);
    checkRange(`${where}.slices.${i}.d`, s.d, limits.slice_d, errs);
    checkRange(`${where}.slices.${i}.twist`, s.twist ?? 0, limits.slice_twist, errs);
    if (i > 0 && !(s.y > part.slices[i - 1].y)) {
      errs.push(`${where}.slices.${i}.y must be above slice ${i - 1} (y values must increase)`);
    }
  });
}

/**
 * Applies edits to a copy of the model.
 * Returns { model, errors, applied }. When errors is non-empty the model must be discarded.
 */
export function applyEdits(model, edits, config) {
  const next = structuredClone(model);
  const errors = [];
  const applied = [];
  const touched = new Set();
  const find = (id) => next.parts.find((p) => p.id === id);

  edits.forEach((e, n) => {
    const tag = `edit ${n} (${e.op})`;
    const partId = e.part ?? e.param?.split('.')[0];
    const part = find(partId);
    if (!part) {
      errors.push(`${tag}: unknown part "${partId}"`);
      return;
    }
    if (e.op === 'lock' || e.op === 'unlock') {
      part.locked = e.op === 'lock';
      applied.push(`${e.op} ${partId}`);
      return;
    }
    if (part.locked) {
      errors.push(`${tag}: part "${partId}" is locked, unlock it first`);
      return;
    }
    touched.add(partId);

    if (e.op === 'insert_slice') {
      if (e.at > part.slices.length) {
        errors.push(`${tag}: at ${e.at} is beyond slice count ${part.slices.length}`);
        return;
      }
      part.slices.splice(e.at, 0, { twist: 0, ...e.slice });
      applied.push(`insert_slice ${partId}@${e.at}`);
      return;
    }
    if (e.op === 'remove_slice') {
      if (e.at >= part.slices.length) {
        errors.push(`${tag}: at ${e.at} does not exist`);
        return;
      }
      part.slices.splice(e.at, 1);
      applied.push(`remove_slice ${partId}@${e.at}`);
      return;
    }

    // set / add on a param path
    const bits = e.param.split('.');
    let holder;
    let key;
    if (bits[1] === 'sides') {
      holder = part;
      key = 'sides';
    } else {
      const slice = part.slices[Number(bits[2])];
      if (!slice) {
        errors.push(`${tag}: slice ${bits[2]} does not exist in part "${partId}"`);
        return;
      }
      holder = slice;
      key = bits[3];
    }
    const before = holder[key] ?? 0;
    holder[key] = e.op === 'set' ? e.value : before + e.delta;
    if (key === 'sides') holder[key] = Math.round(holder[key]);
    applied.push(`${e.op} ${e.param}: ${before} -> ${holder[key]}`);
  });

  // Range and ordering checks run once on every touched part, after all edits.
  for (const id of touched) validatePart(find(id), config.limits, errors);
  return { model: next, errors, applied };
}

/** Full validation + application. Returns { ok, errors, model, applied }. */
export function processDecision(decision, model, state, config) {
  const errors = [...schemaErrors(decision)];
  if (errors.length) return { ok: false, errors };
  errors.push(...stateErrors(decision, state, config));
  if (decision.target_part && !model.parts.some((p) => p.id === decision.target_part)) {
    errors.push(`target_part "${decision.target_part}" does not exist`);
  }
  if (decision.edits.length > config.limits.max_edits_per_round) {
    errors.push(`more than ${config.limits.max_edits_per_round} edits in one round`);
  }
  if (errors.length) return { ok: false, errors };
  const res = applyEdits(model, decision.edits, config);
  if (res.errors.length) return { ok: false, errors: res.errors };
  return { ok: true, errors: [], model: res.model, applied: res.applied };
}
