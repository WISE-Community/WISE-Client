import { getHiddenPostIds, getHiddenReason } from './visibility';

describe('visibility', () => {
  const flag = (studentWorkId: number, action: string, serverSaveTime: number) => ({
    type: 'inappropriateFlag',
    studentWorkId,
    serverSaveTime,
    data: { action }
  });
  const root = { id: 1, studentData: {} };
  const reply = { id: 2, studentData: { componentStateIdReplyingTo: 1 } };

  it('takes the latest flag of each post, so a restore undoes a hide', () => {
    expect(getHiddenPostIds([flag(1, 'Delete', 1), flag(1, 'Undo Delete', 2)])).toEqual(new Set());
    expect(getHiddenPostIds([flag(1, 'Undo Delete', 1), flag(1, 'Delete', 2)])).toEqual(
      new Set([1])
    );
  });

  it('ignores annotations that are not flags', () => {
    expect(getHiddenPostIds([{ type: 'score', studentWorkId: 1, data: { value: 3 } }])).toEqual(
      new Set()
    );
  });

  it('tells a post hidden itself from one hidden through its root', () => {
    expect(getHiddenReason(reply, new Set([2]))).toEqual('post');
    expect(getHiddenReason(reply, new Set([1]))).toEqual('thread');
    expect(getHiddenReason(root, new Set([1]))).toEqual('post');
    expect(getHiddenReason(reply, new Set())).toBeNull();
  });
});
