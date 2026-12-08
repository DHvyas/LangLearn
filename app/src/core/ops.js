// Every change is a small instruction ("add this try", "set the Bengali") rather than a whole new copy.
// Instructions are re-applied on top of the latest saved phrase, so two phones editing at once,
// or one phone catching up after being offline, never wipe out each other's changes.
// applyOp must be deterministic and safe to apply twice.

const clean = (e) => (e && e.roman ? { roman: e.roman, ...(e.script ? { script: e.script } : {}) } : null);

export function applyOp(p, op) {
  switch (op.type) {
    case 'create':
      // Replaying a create over an existing phrase leaves it alone.
      return p || { audio: {}, attempts: [], ...op.phrase };
    case 'edit': {
      if (!p) return null;
      const next = { ...p, editedAt: op.at };
      for (const [k, v] of Object.entries(op.fields)) {
        next[k] = k === 'gu' || k === 'bn' ? clean(v) : v;
      }
      return next;
    }
    case 'setAudio':
      if (!p) return null;
      return { ...p, audio: { ...(p.audio || {}), [op.lang]: op.audio } };
    case 'addAttempt': {
      if (!p) return null;
      const attempts = p.attempts || [];
      if (attempts.some((a) => a.id === op.attempt.id)) return p;
      return { ...p, attempts: [...attempts, op.attempt] };
    }
    case 'react': {
      if (!p) return null;
      return {
        ...p,
        attempts: (p.attempts || []).map((a) => (a.id === op.attemptId ? { ...a, reaction: op.reaction, reactedAt: op.at } : a)),
      };
    }
    case 'delete':
      return null;
    default:
      throw new Error(`Unknown change: ${op.type}`);
  }
}

export const applyOps = (p, ops) => ops.reduce(applyOp, p);

// ---------- builders, so screens don't hand-write instructions ----------

const now = () => new Date().toISOString();

export const createOp = (phrase) => ({ type: 'create', id: phrase.id, phrase });
export const editOp = (id, fields) => ({ type: 'edit', id, fields, at: now() });
export const setAudioOp = (id, lang, audio) => ({ type: 'setAudio', id, lang, audio });
export const addAttemptOp = (id, attempt) => ({ type: 'addAttempt', id, attempt });
export const reactOp = (id, attemptId, reaction) => ({ type: 'react', id, attemptId, reaction, at: now() });
export const deleteOp = (id) => ({ type: 'delete', id });
