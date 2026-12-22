import { followReplyChain, PostId } from './directReply';

export interface ReplyTreeEntry {
  reply: any;
  /** Levels below the top-level post as drawn: 1 for a reply shown directly under it. */
  depth: number;
}

/**
 * The replies of one thread in reading order: each reply directly after the one it answers, with
 * the replies to a post in the order they were given, which is the order they were saved.
 *
 * A reply hangs under the nearest reply up its chain that is among `replies`, and otherwise under
 * the top-level post. So a reply hidden from this view, or a teacher's selection of replies, never
 * drops the replies below it out of the thread.
 *
 * @param replies the replies to draw, in the order they were saved
 * @param postsById every post the replies may answer, which can include posts not drawn
 */
export function buildReplyTree(replies: any[], postsById: Map<PostId, any>): ReplyTreeEntry[] {
  const drawn = new Set<PostId>(replies.map((reply) => reply.id));
  const children = new Map<PostId, any[]>();
  const topLevel: any[] = [];
  for (const reply of replies) {
    const parent = followReplyChain(reply, postsById)?.ancestors.find((ancestor) =>
      drawn.has(ancestor.id)
    );
    if (parent == null) {
      topLevel.push(reply);
    } else {
      if (!children.has(parent.id)) {
        children.set(parent.id, []);
      }
      children.get(parent.id).push(reply);
    }
  }
  const entries: ReplyTreeEntry[] = [];
  const stack: ReplyTreeEntry[] = [...topLevel].reverse().map((reply) => ({ reply, depth: 1 }));
  while (stack.length > 0) {
    const entry = stack.pop();
    entries.push(entry);
    const below = children.get(entry.reply.id) ?? [];
    for (let i = below.length - 1; i >= 0; i--) {
      stack.push({ reply: below[i], depth: entry.depth + 1 });
    }
  }
  return entries;
}

/**
 * What a collapsed thread shows: its latest reply and, when that reply answers another drawn
 * reply, that one too, so the latest reply can be read without opening the thread.
 */
export function collapsedReplyTree(tree: ReplyTreeEntry[], latest: any): ReplyTreeEntry[] {
  const index = tree.findIndex((entry) => entry.reply === latest);
  if (index < 0) {
    return [];
  }
  const depth = tree[index].depth;
  for (let i = index - 1; i >= 0 && depth > 1; i--) {
    if (tree[i].depth === depth - 1) {
      return [
        { reply: tree[i].reply, depth: 1 },
        { reply: latest, depth: 2 }
      ];
    }
  }
  return [{ reply: latest, depth: 1 }];
}
