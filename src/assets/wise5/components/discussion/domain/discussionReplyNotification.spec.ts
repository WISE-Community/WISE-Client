import { Notification } from '../../../../../app/domain/notification';
import { DiscussionReplyNavigation, getNotifiedReplyId } from './discussionReplyNotification';

function alert(data: any, type: string = 'DiscussionReply'): Notification {
  return new Notification({ type, data });
}

describe('getNotifiedReplyId', () => {
  it('reads the reply from data stored as an object or as a JSON string', () => {
    expect(getNotifiedReplyId(alert({ replyId: 4 }))).toEqual(4);
    expect(getNotifiedReplyId(alert('{"replyId":5}'))).toEqual(5);
  });

  it('returns null for an alert saved before the reply was recorded', () => {
    expect(getNotifiedReplyId(alert(null))).toBeNull();
    expect(getNotifiedReplyId(alert({}))).toBeNull();
  });

  it('returns null for data that is not a reply ID', () => {
    for (const data of [
      '{not json',
      '"text"',
      { replyId: '' },
      { replyId: NaN },
      { replyId: {} }
    ]) {
      expect(getNotifiedReplyId(alert(data)))
        .withContext(JSON.stringify(data))
        .toBeNull();
    }
  });

  it('returns null for an alert of another type', () => {
    expect(getNotifiedReplyId(alert({ replyId: 4 }, 'teacherToStudent'))).toBeNull();
  });
});

describe('DiscussionReplyNavigation', () => {
  it('keeps a target until it is taken, and only that target', () => {
    const navigation = new DiscussionReplyNavigation();
    const first = { nodeId: 'node1', componentId: 'c1', replyId: 4 };
    const second = { nodeId: 'node1', componentId: 'c1', replyId: 5 };
    const seen = [];
    navigation.open(first);
    navigation.open(second);
    navigation.take(first);
    navigation.target$.subscribe((target) => seen.push(target));
    navigation.take(second);
    expect(seen).toEqual([second, null]);
  });
});
