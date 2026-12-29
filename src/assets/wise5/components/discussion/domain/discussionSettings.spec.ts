import { getMaxReplyDepth, isAuthorRecordingEnabled } from './discussionSettings';

describe('getMaxReplyDepth', () => {
  it('is 1 for a Discussion authored before the option existed', () => {
    expect(getMaxReplyDepth({})).toEqual(1);
    expect(getMaxReplyDepth({ maxReplyDepth: 7 })).toEqual(1);
  });

  it('is 5 when replying to comments is on and no depth was set', () => {
    expect(getMaxReplyDepth({ isReplyToCommentEnabled: true })).toEqual(5);
    expect(getMaxReplyDepth({ isReplyToCommentEnabled: true, maxReplyDepth: '3' })).toEqual(5);
  });

  it('keeps the depth between 2 and 10', () => {
    const depth = (maxReplyDepth: number) =>
      getMaxReplyDepth({ isReplyToCommentEnabled: true, maxReplyDepth });
    expect(depth(1)).toEqual(2);
    expect(depth(3)).toEqual(3);
    expect(depth(10)).toEqual(10);
    expect(depth(50)).toEqual(10);
  });
});

describe('isAuthorRecordingEnabled', () => {
  it('is off unless the author turned it on', () => {
    expect(isAuthorRecordingEnabled({})).toBeFalse();
    expect(isAuthorRecordingEnabled({ isAuthorRecordingEnabled: 'true' })).toBeFalse();
    expect(isAuthorRecordingEnabled({ isAuthorRecordingEnabled: true })).toBeTrue();
  });
});
