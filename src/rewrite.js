// When a style's build step (for example a render preflight: overlaps, empty stage, pacing) rejects a spec that already passed
// check(), the AI writer gets the findings and writes the spec again, instead of the same build failing three times.
// A style opts in by throwing an Error that carries `specFeedback` (a text with the findings).
const WRITER_BRAINS = ['claude_code', 'gemini', 'ollama'];   // a spec you pasted or queued yourself is never rewritten by a machine

/** Decide what to do with an error thrown by a stage. Returns null (handle it as an ordinary failure) or { used, max, feedback }. */
export function rewriteRequest(cfg, job, err) {
  if (!err || !err.specFeedback || job.stage !== 'build') return null;
  if (!WRITER_BRAINS.includes(job.s.brain)) return null;
  const used = job.s.specRewrites || 0, max = cfg.run?.max_spec_rewrites ?? 2;
  if (used >= max) return null;
  return { used, max, feedback: String(err.specFeedback).slice(0, 3000) };
}

/** The message the writer gets (the spec is in spec.json / shown again for API brains). */
export const rewriteText = feedback =>
  `The spec passed the format checks, but the render stage rejected it with these findings. Change the spec so they go away (shorter or fewer items, different positions, fewer words where it is too dense), keep the topic, and write spec.json again:\n${feedback}`;
