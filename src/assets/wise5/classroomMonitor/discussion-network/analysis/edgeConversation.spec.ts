import { DIRECT_REPLY_FIELD } from '../../../components/discussion/domain/directReply';
import { AUTHOR_FIELD } from '../../../components/discussion/domain/authorship';
import { buildStudentNetwork, buildTeamNetwork, StudentNetworkInput } from './discussionNetwork';
import { buildDiscussionScope } from './replyEvents';
import { edgeConversation, nodeConversation } from './edgeConversation';

/*
 * Workgroup 10 is student 7 alone; workgroup 11 is students 8 and 9.
 *
 *   post  wg  authors  answers  time  text
 *   1     10  7        -        100   Question
 *   2     11  8, 9     1        200   Answer
 *   3     10  7        2        300   Back
 *   4     11  8        1        400   Again (with an attachment)
 *   5     11  9        1        500   hidden by the teacher
 */
const posts = [
  post(1, 10, 100, 'Question', [7]),
  post(2, 11, 200, 'Answer', [8, 9], 1),
  post(3, 10, 300, 'Back', [7], 2),
  post(4, 11, 400, 'Again', [8], 1, [{}]),
  post(5, 11, 500, 'Hidden', [9], 1)
];
const hide = { type: 'inappropriateFlag', studentWorkId: 5, data: { action: 'Delete' } };

function input(excludeHidden = false): StudentNetworkInput {
  return {
    posts,
    annotations: [{ ...hide, serverSaveTime: 600 }],
    roster: [
      { workgroupId: 10, periodId: 1, userIds: [7] },
      { workgroupId: 11, periodId: 1, userIds: [8, 9] }
    ],
    students: [
      { userId: 7, periodId: 1, workgroupId: 10 },
      { userId: 8, periodId: 1, workgroupId: 11 },
      { userId: 9, periodId: 1, workgroupId: 11 }
    ],
    periodId: 1,
    excludeHidden
  };
}

function networks(excludeHidden = false) {
  const scopeInput = input(excludeHidden);
  const scope = buildDiscussionScope(scopeInput);
  return {
    scope,
    teams: buildTeamNetwork(scope, scopeInput),
    students: buildStudentNetwork(scope, scopeInput)
  };
}

describe('edgeConversation', () => {
  it('lists the replies one way, oldest first, each with the post it answered', () => {
    const { scope, teams } = networks();
    const conversation = edgeConversation(teams, scope, 11, 10, true);
    expect(conversation.items.map((item) => item.replyId)).toEqual([2, 4, 5]);
    expect(conversation.items.map((item) => item.answered.text)).toEqual([
      'Question',
      'Question',
      'Question'
    ]);
    expect(conversation.items[0].reply.text).toEqual('Answer');
    expect(conversation.items[1].reply.attachments).toEqual(1);
    expect(conversation.weight).toEqual(3);
  });

  it('adds the other direction when direction is ignored, as the number on the line does', () => {
    const { scope, teams } = networks();
    const conversation = edgeConversation(teams, scope, 10, 11, false);
    expect(
      conversation.items.map((item) => [item.replyId, item.replyAuthors, item.answeredAuthors])
    ).toEqual([
      [2, [11], [10]],
      [3, [10], [11]],
      [4, [11], [10]],
      [5, [11], [10]]
    ]);
    expect(conversation.weight).toEqual(4);
  });

  it('lists only what the number counts when hidden posts are left out', () => {
    const { scope, teams } = networks(true);
    const conversation = edgeConversation(teams, scope, 11, 10, true);
    expect(conversation.items.map((item) => item.replyId)).toEqual([2, 4]);
    expect(conversation.weight).toEqual(2);
  });

  it('gives each reply its share of a student tie, so the list explains a fractional number', () => {
    const { scope, students } = networks();
    const conversation = edgeConversation(students, scope, 8, 7, true);
    expect(conversation.items.map((item) => [item.replyId, item.share])).toEqual([
      [2, 0.5],
      [4, 1]
    ]);
    expect(conversation.weight).toEqual(1.5);
  });

  it('says which posts students do not see, and whether through their own flag or the root', () => {
    const { scope, teams } = networks();
    const own = edgeConversation(teams, scope, 11, 10, true, new Set([5]));
    expect(own.items.map((item) => [item.replyId, item.reply.hidden])).toEqual([
      [2, null],
      [4, null],
      [5, 'post']
    ]);
    const root = edgeConversation(teams, scope, 10, 11, true, new Set([1]));
    // Post 3 answers post 2; both sit under the hidden root 1 and neither has a flag of its own
    expect([root.items[0].reply.hidden, root.items[0].answered.hidden]).toEqual([
      'thread',
      'thread'
    ]);
  });

  it('lists one reply written by two students to their own post once, with its whole weight', () => {
    const coauthored = [
      post(1, 11, 100, 'Question', [8, 9]),
      post(2, 11, 200, 'Answer', [8, 9], 1),
      post(3, 11, 300, 'Separate', [8, 9], 1)
    ];
    const scopeInput = { ...input(), posts: coauthored, annotations: [] };
    const scope = buildDiscussionScope(scopeInput);
    const students = buildStudentNetwork(scope, scopeInput);
    const conversation = edgeConversation(students, scope, 8, 9, false);
    expect(
      conversation.items.map((item) => [
        item.replyId,
        item.share,
        [...item.replyAuthors].sort(),
        [...item.answeredAuthors].sort()
      ])
    ).toEqual([
      [2, 1, [8, 9], [8, 9]],
      [3, 1, [8, 9], [8, 9]]
    ]);
    expect(conversation.weight).toEqual(2);
  });

  it('uses the same complete authorship in a tie and in both participant conversations', () => {
    const { scope, students } = networks(true);
    const tie = edgeConversation(students, scope, 8, 7, true);
    for (const conversation of [
      tie,
      nodeConversation(students, scope, 8),
      nodeConversation(students, scope, 7)
    ]) {
      const answer = conversation.items.filter((item) => item.replyId === 2);
      expect(answer.length).toBe(1);
      expect(answer[0].reply.authorIds).toEqual([8, 9]);
      expect(answer[0].answered.authorIds).toEqual([7]);
      const back = conversation.items.find((item) => item.replyId === 3);
      if (back != null) {
        expect(back.answered.authorIds).toEqual([8, 9]);
      }
    }
    expect(tie.items[0].share).toBe(0.5);
    expect(tie.items[0].replyAuthors).toEqual([8]);
  });

  it('is empty for two nodes that never replied to each other', () => {
    const { scope, students } = networks();
    expect(edgeConversation(students, scope, 8, 9, false)).toEqual({
      items: [],
      weight: 0
    });
  });
});

describe('nodeConversation', () => {
  it("lists every reply behind a team's ties once, oldest first, with its direction", () => {
    const { scope, teams } = networks();
    const conversation = nodeConversation(teams, scope, 10);
    expect(conversation.others).toEqual([11]);
    expect(
      conversation.items.map((item) => [item.replyId, item.outgoing, item.incoming, item.others])
    ).toEqual([
      [2, false, true, [11]],
      [3, true, false, [11]],
      [4, false, true, [11]],
      [5, false, true, [11]]
    ]);
  });

  it('merges the ties a reply with several authors counts towards into one item', () => {
    const { scope, students } = networks();
    const conversation = nodeConversation(students, scope, 7);
    expect([...conversation.others].sort()).toEqual([8, 9]);
    const answer = conversation.items.find((item) => item.replyId === 2);
    expect([...answer.replyAuthors].sort()).toEqual([8, 9]);
    expect([...answer.others].sort()).toEqual([8, 9]);
    expect(conversation.items.map((item) => item.replyId)).toEqual([2, 3, 4, 5]);
  });

  it('follows the filters its ties follow', () => {
    const { scope, teams } = networks(true);
    expect(nodeConversation(teams, scope, 10).items.map((i) => i.replyId)).toEqual([2, 3, 4]);
  });

  it('is empty for a node with no ties', () => {
    const { scope, teams } = networks();
    expect(nodeConversation(teams, scope, 99)).toEqual({ items: [], others: [] });
  });
});

function post(
  id: number,
  workgroupId: number,
  time: number,
  response: string,
  authors: number[],
  targetId?: number,
  attachments: any[] = []
): any {
  const studentData: any = { isSubmit: true, response, attachments, [AUTHOR_FIELD]: authors };
  if (targetId != null) {
    studentData.componentStateIdReplyingTo = 1;
    studentData[DIRECT_REPLY_FIELD] = targetId;
  }
  return { id, workgroupId, periodId: 1, serverSaveTime: time, studentData };
}
