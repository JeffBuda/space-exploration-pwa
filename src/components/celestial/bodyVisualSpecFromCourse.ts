import {
  getBodyVisualSpec,
  type BodyKind,
  type BodyVisualSpec,
} from '@/engine/celestialAppearance';
import type { Course } from '@/engine/minigames/minigame.types';

/** Parses `seed::KIND::bodyRef::attempt` from its right-hand segments; null when the key has no such shape. */
function specFromRunKey(runKey: string, fallbackKind: BodyKind): BodyVisualSpec | null {
  const segments = runKey.split('::');
  const attempt = segments.at(-1) ?? '';
  const bodyRef = segments.at(-2) ?? '';
  if (segments.length < 4 || !bodyRef || !/^\d+$/.test(attempt)) return null;
  const seed = segments.slice(0, -3).join('::');
  const bodyId = bodyRef.split('|')[0] ?? bodyRef;
  const pipeKind = bodyRef.split('|').at(-1);
  return getBodyVisualSpec(seed, {
    id: bodyId,
    kind: pipeKind === 'moon' ? 'moon' : fallbackKind,
  });
}

/**
 * The visual spec for a minigame run on a body. Entry facts (`course.seed` +
 * `course.bodyId`, fixed when the run starts) win; otherwise the run key is
 * parsed, and a key with neither falls back to deriving from the key itself
 * (sandbox/story runs).
 */
export function bodyVisualSpecFromCourse(
  course: Course | undefined,
  runKey: string
): BodyVisualSpec {
  const courseKind: BodyKind = course?.kind === 'moon' ? 'moon' : 'planet';
  if (course?.seed && course.bodyId) {
    return getBodyVisualSpec(course.seed, { id: course.bodyId, kind: courseKind });
  }
  return (
    specFromRunKey(runKey, courseKind) ??
    getBodyVisualSpec(runKey, { id: runKey, kind: courseKind })
  );
}
