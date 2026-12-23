import {
  DIRECT_REPLY_FIELD,
  followReplyChain,
  getThreadRootId,
  indexPostsById,
  resolveDirectReplyTarget
} from './directReply';

const root = post(1, 10);
const reply = post(2, 11, { componentStateIdReplyingTo: 1 });
const otherRoot = post(3, 12);
const otherReply = post(4, 13, { componentStateIdReplyingTo: 3 });
const postsById = indexPostsById([root, reply, otherRoot, otherReply]);

describe('directReply', () => {
  describe('getThreadRootId', () => {
    it('is the post itself for a top-level post', () => {
      expect(getThreadRootId(root)).toEqual(1);
    });

    it('is the top-level post for a reply, whatever the reply answers', () => {
      expect(getThreadRootId(replyTo(2))).toEqual(1);
    });
  });

  describe('resolveDirectReplyTarget', () => {
    it('resolves a reply that recorded no target to the top-level post', () => {
      expect(resolveDirectReplyTarget(reply, postsById)).toEqual({ kind: 'resolved', post: root });
    });

    it('resolves a reply to another reply in the same thread', () => {
      expect(resolveDirectReplyTarget(replyTo(2), postsById)).toEqual({
        kind: 'resolved',
        post: reply
      });
    });

    it('reports a target that is not among the loaded posts', () => {
      expect(resolveDirectReplyTarget(replyTo(99), postsById)).toEqual({
        kind: 'missingTarget',
        targetId: 99
      });
    });

    it('rejects a target in another thread instead of falling back to the top-level post', () => {
      expect(resolveDirectReplyTarget(replyTo(4), postsById)).toEqual({
        kind: 'invalidTarget',
        targetId: 4,
        reason: 'otherThread'
      });
    });

    it('rejects a malformed target and a reply that names itself', () => {
      expect(resolveDirectReplyTarget(replyTo(null), postsById)).toEqual({
        kind: 'invalidTarget',
        targetId: null,
        reason: 'malformedId'
      });
      expect(resolveDirectReplyTarget(replyTo(7), postsById)).toEqual({
        kind: 'invalidTarget',
        targetId: 7,
        reason: 'selfReference'
      });
    });

    it('rejects a target that was never submitted', () => {
      const draft = post(5, 14, { componentStateIdReplyingTo: 1, isSubmit: false });
      expect(resolveDirectReplyTarget(replyTo(5), indexPostsById([root, draft]))).toEqual({
        kind: 'invalidTarget',
        targetId: 5,
        reason: 'notSubmitted'
      });
    });

    it('rejects a target in another period', () => {
      const elsewhere = { ...post(6, 15, { componentStateIdReplyingTo: 1 }), periodId: 2 };
      expect(
        resolveDirectReplyTarget({ ...replyTo(6), periodId: 1 }, indexPostsById([root, elsewhere]))
      ).toEqual({ kind: 'invalidTarget', targetId: 6, reason: 'otherPeriod' });
    });
  });

  describe('followReplyChain', () => {
    function chainIds(posts: any[], replyId: number): any {
      const byId = indexPostsById([root, ...posts]);
      const chain = followReplyChain(byId.get(replyId), byId);
      return chain && { ancestors: chain.ancestors.map((p) => p.id), anchored: chain.anchored };
    }

    it('lists the replies above a reply up to the top-level post', () => {
      const posts = [threadReply(2), threadReply(3, 2), threadReply(4, 3)];
      expect(chainIds(posts, 4)).toEqual({ ancestors: [3, 2], anchored: true });
      expect(chainIds(posts, 2)).toEqual({ ancestors: [], anchored: true });
    });

    it('stops where a target is not found', () => {
      const posts = [threadReply(4, 3), threadReply(5, 4)];
      expect(chainIds(posts, 5)).toEqual({ ancestors: [4], anchored: false });
    });

    it('gives null for a loop of targets', () => {
      expect(chainIds([threadReply(2, 3), threadReply(3, 2)], 2)).toBeNull();
    });

    it('follows the deepest chain an author can allow, and no further', () => {
      const posts = [threadReply(2)];
      for (let id = 3; id <= 12; id++) {
        posts.push(threadReply(id, id - 1));
      }
      expect(chainIds(posts, 11).ancestors.length).toEqual(9);
      expect(chainIds(posts, 12)).toBeNull();
    });
  });
});

function post(id: number, workgroupId: number, studentData: any = {}): any {
  return {
    id,
    workgroupId,
    studentData: { isSubmit: true, response: `post ${id}`, ...studentData }
  };
}

function replyTo(targetId: any): any {
  return post(7, 16, { componentStateIdReplyingTo: 1, [DIRECT_REPLY_FIELD]: targetId });
}

function threadReply(id: number, targetId?: number): any {
  const studentData: any = { componentStateIdReplyingTo: 1 };
  if (targetId !== undefined) {
    studentData[DIRECT_REPLY_FIELD] = targetId;
  }
  return post(id, 20 + id, studentData);
}
