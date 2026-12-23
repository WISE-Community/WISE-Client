/**
 * Discussion options an author sets per component.
 *
 * Replying to a comment is off when absent, so a unit authored before the option existed keeps its
 * flat discussion: replies go only to the top-level post.
 */
export const DEFAULT_MAX_REPLY_DEPTH = 5;
export const MIN_MAX_REPLY_DEPTH = 2;
export const MAX_MAX_REPLY_DEPTH = 10;

export function isReplyToCommentEnabled(componentContent: any): boolean {
  return componentContent?.isReplyToCommentEnabled === true;
}

/**
 * Levels of replies below the top-level post that students may create: 1 when replying to a
 * comment is off. A stored value outside the allowed range is clamped rather than trusted, since
 * the JSON tab lets an author type anything.
 */
export function getMaxReplyDepth(componentContent: any): number {
  if (!isReplyToCommentEnabled(componentContent)) {
    return 1;
  }
  const value = componentContent.maxReplyDepth;
  if (!Number.isInteger(value)) {
    return DEFAULT_MAX_REPLY_DEPTH;
  }
  return Math.min(MAX_MAX_REPLY_DEPTH, Math.max(MIN_MAX_REPLY_DEPTH, value));
}
