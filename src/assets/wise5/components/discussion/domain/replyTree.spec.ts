import { DIRECT_REPLY_FIELD, indexPostsById } from './directReply';
import { buildReplyTree, collapsedReplyTree } from './replyTree';

const root = { id: 1, studentData: { isSubmit: true } };

function reply(id: number, target?: number): any {
  const studentData: any = { isSubmit: true, componentStateIdReplyingTo: 1 };
  if (target !== undefined) {
    studentData[DIRECT_REPLY_FIELD] = target;
  }
  return { id, studentData };
}

function tree(replies: any[], drawn: any[] = replies) {
  return buildReplyTree(drawn, indexPostsById([root, ...replies])).map((entry) => [
    entry.reply.id,
    entry.depth
  ]);
}

describe('buildReplyTree', () => {
  it('puts a reply directly under the reply it answers, before later replies to the post', () => {
    const replies = [reply(2), reply(3, 2), reply(4), reply(5, 3)];
    expect(tree(replies)).toEqual([
      [2, 1],
      [3, 2],
      [5, 3],
      [4, 1]
    ]);
  });

  it('keeps the replies to one post in the order they were saved', () => {
    const replies = [reply(2), reply(3, 2), reply(4, 2)];
    expect(tree(replies)).toEqual([
      [2, 1],
      [3, 2],
      [4, 2]
    ]);
  });

  it('draws a reply whose target is in another thread under the post', () => {
    const elsewhere = { id: 9, studentData: { isSubmit: true, componentStateIdReplyingTo: 8 } };
    const replies = [reply(2, 9)];
    expect(
      buildReplyTree(replies, indexPostsById([root, elsewhere, ...replies])).map(
        (entry) => entry.depth
      )
    ).toEqual([1]);
  });

  it('hangs a reply under the nearest drawn post when the one it answers is not drawn', () => {
    const replies = [reply(2), reply(3, 2), reply(4, 3)];
    expect(tree(replies, [replies[0], replies[2]])).toEqual([
      [2, 1],
      [4, 2]
    ]);
  });

  it('draws every reply once even when recorded targets form a loop', () => {
    const replies = [reply(2, 3), reply(3, 2)];
    expect(tree(replies)).toEqual([
      [2, 1],
      [3, 1]
    ]);
  });
});

describe('collapsedReplyTree', () => {
  const replies = [reply(2), reply(3, 2), reply(4), reply(5, 3)];
  const full = buildReplyTree(replies, indexPostsById([root, ...replies]));

  it('shows the latest reply with the reply it answers', () => {
    expect(collapsedReplyTree(full, replies[3]).map((e) => [e.reply.id, e.depth])).toEqual([
      [3, 1],
      [5, 2]
    ]);
  });

  it('shows only the latest reply when it answers the post', () => {
    expect(collapsedReplyTree(full, replies[2]).map((e) => [e.reply.id, e.depth])).toEqual([
      [4, 1]
    ]);
  });
});
