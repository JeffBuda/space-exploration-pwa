import {
  getBodyVisualSpec,
  type BodyKind,
  type BodyVisualSpec,
} from '@/engine/celestialAppearance';
import type { Course } from '@/engine/minigames/minigame.types';

/**
 * The visual spec for a minigame run on a body. Entry facts (`course.seed` +
 * `course.bodyId`, fixed when the run starts) win; otherwise the run key
 * (`seed::KIND::bodyRef::attempt`) is parsed, and a key with neither falls
 * back to deriving from the key itself (sandbox/story runs).
 */
export function bodyVisualSpecFromCourse(
  course: Course | undefined,
  runKey: string,
  kind: string
): BodyVisualSpec {
  const courseKind: BodyKind = course?.kind === 'moon' ? 'moon' : 'planet';
  if (course?.seed && course.bodyId) {
    return getBodyVisualSpec(course.seed, { id: course.bodyId, kind: courseKind });
  }
  const marker = `::${kind}::`;
  const at = runKey.indexOf(marker);
  if (at > 0) {
    const seed = runKey.slice(0, at);
    const rest = runKey.slice(at + marker.length);
    const bodyRef = rest.slice(0, Math.max(0, rest.lastIndexOf('::')));
    const bodyId = bodyRef.split('|')[0] ?? bodyRef;
    const pipeKind = bodyRef.split('|').at(-1);
    return getBodyVisualSpec(seed, {
      id: bodyId,
      kind: pipeKind === 'moon' ? 'moon' : courseKind,
    });
  }
  return getBodyVisualSpec(runKey, { id: runKey, kind: courseKind });
}
