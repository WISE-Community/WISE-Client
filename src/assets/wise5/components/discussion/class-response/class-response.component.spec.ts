import { ComponentFixture, fakeAsync, TestBed, tick } from '@angular/core/testing';
import { ConfigService } from '../../../services/configService';
import { ClassResponse } from './class-response.component';
import { MockComponent, MockProvider } from 'ng-mocks';
import { SaveTimeMessageComponent } from '../../../common/save-time-message/save-time-message.component';
import { provideRouter } from '@angular/router';
import { DIRECT_REPLY_FIELD } from '../domain/directReply';

let fixture: ComponentFixture<ClassResponse>;
let component: ClassResponse;
let reply1: any = createComponentState('Hello');
let reply2: any = createComponentState('World');
describe('ClassResponseComponent', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ClassResponse, MockComponent(SaveTimeMessageComponent)],
      providers: [MockProvider(ConfigService), provideRouter([])]
    });
    fixture = TestBed.createComponent(ClassResponse);
    component = fixture.componentInstance;
    component.response = createComponentState();
    fixture.detectChanges();
  });

  injectLinks();
  showLastReply();
  showAllReplies();
  replyEntered();
  flatDiscussion();
  replyToAReply();
  threadAsATree();
  directReplyLabel();
  teamAuthors();
  hiddenWhileGrading();
  replyFromAlert();
});

function createComponentState(responseText: string = '', replies: any[] = []): any {
  return {
    studentData: {
      response: responseText
    },
    replies: replies
  };
}

function injectLinks() {
  describe('injectLinks', () => {
    it('should not modify text that does not have a link', () => {
      const responseText: string = 'Hello World';
      expect(component['injectLinks'](responseText)).toEqual(responseText);
    });

    it('should inject link into text that does have a link', () => {
      const url = 'https://www.berkeley.edu';
      const responseText: string = `Go to ${url}`;
      const modifiedText: string = `Go to <a href="${url}" target="_blank">${url}</a>`;
      expect(component['injectLinks'](responseText)).toEqual(modifiedText);
    });

    it('should inject link into text that does have a link that does not start with http', () => {
      const url = 'www.berkeley.edu';
      const responseText: string = `Go to ${url}`;
      const modifiedText: string = `Go to <a href="//${url}" target="_blank">${url}</a>`;
      expect(component['injectLinks'](responseText)).toEqual(modifiedText);
    });
  });
}

function setReplies(componentState: any): void {
  componentState.replies = [reply1, reply2];
  return componentState;
}

function showLastReply() {
  describe('showLastReply', () => {
    it('should show the last reply', () => {
      setReplies(component.response);
      component['showLastReply']();
      expect(component['repliesToShow'].length).toEqual(1);
      expect(component['repliesToShow'][0]).toEqual(reply2);
    });
  });
}

function showAllReplies() {
  describe('showAllReplies', () => {
    it('should show all replies', () => {
      setReplies(component.response);
      component['showAllReplies']();
      expect(component['repliesToShow'].length).toEqual(2);
      expect(component['repliesToShow'][0]).toEqual(reply1);
      expect(component['repliesToShow'][1]).toEqual(reply2);
    });
  });
}

function replyEntered() {
  describe('replyEntered', () => {
    let textarea: HTMLTextAreaElement;
    beforeEach(() => {
      component.mode = 'student';
      component.response.replyText = '我同意你的看法';
      fixture.detectChanges();
      textarea = fixture.nativeElement.querySelector('.new-reply-input');
      spyOn(component.submitButtonClicked, 'emit');
    });

    it('should not submit when Enter confirms an IME composition', () => {
      pressKey(textarea, 'keydown', { key: 'Process', isComposing: true }, 229);
      pressKey(textarea, 'keyup', { key: 'Enter' }, 13);
      expect(component.submitButtonClicked.emit).not.toHaveBeenCalled();
      expect(component.response.replyText).toEqual('我同意你的看法');
    });

    it('should not submit when the Enter keydown is reported as composing', () => {
      pressKey(textarea, 'keydown', { key: 'Enter', isComposing: true }, 13);
      expect(component.submitButtonClicked.emit).not.toHaveBeenCalled();
      expect(component.response.replyText).toEqual('我同意你的看法');
    });

    it('should not submit when the Enter keydown has key code 229 after composition ends', () => {
      pressKey(textarea, 'keydown', { key: 'Enter', isComposing: false }, 229);
      expect(component.submitButtonClicked.emit).not.toHaveBeenCalled();
      expect(component.response.replyText).toEqual('我同意你的看法');
    });

    it('should submit the reply exactly as typed when Enter is pressed', () => {
      const keydown = pressKey(textarea, 'keydown', { key: 'Enter' }, 13);
      pressKey(textarea, 'keyup', { key: 'Enter' }, 13);
      expect(keydown.defaultPrevented).toBeTrue();
      expect(component.submitButtonClicked.emit).toHaveBeenCalledOnceWith({
        text: '我同意你的看法',
        threadRootId: component.response.id,
        authorUserIds: []
      });
    });

    it('should send a reply once when Enter is pressed again while it is saving', () => {
      pressKey(textarea, 'keydown', { key: 'Enter' }, 13);
      pressKey(textarea, 'keydown', { key: 'Enter' }, 13);
      expect(component.submitButtonClicked.emit).toHaveBeenCalledTimes(1);
    });

    it('should not submit when Shift+Enter is pressed', () => {
      pressKey(textarea, 'keydown', { key: 'Enter', shiftKey: true }, 13);
      pressKey(textarea, 'keyup', { key: 'Enter', shiftKey: true }, 13);
      expect(component.submitButtonClicked.emit).not.toHaveBeenCalled();
      expect(component.response.replyText).toEqual('我同意你的看法');
    });
  });
}

function pressKey(
  target: HTMLElement,
  type: string,
  init: KeyboardEventInit,
  keyCode: number
): KeyboardEvent {
  const event = new KeyboardEvent(type, { bubbles: true, cancelable: true, ...init });
  Object.defineProperty(event, 'keyCode', { get: () => keyCode });
  target.dispatchEvent(event);
  return event;
}

function renderThread(replies: any[], mode: string = 'student', maxReplyDepth: number = 5): void {
  fixture = TestBed.createComponent(ClassResponse);
  component = fixture.componentInstance;
  component.response = {
    id: 1,
    usernames: 'Anonymous Tiger',
    studentData: { isSubmit: true, response: 'Why do leaves change color?' },
    replies: replies
  };
  component.mode = mode;
  component.isDisabled = false;
  component.maxReplyDepth = maxReplyDepth;
  fixture.detectChanges();
}

function expandThread(): void {
  component['toggleExpanded']();
  fixture.detectChanges();
}

function threadReply(id: number, usernames: string, studentData: any = {}): any {
  return {
    id: id,
    usernames: usernames,
    studentData: {
      isSubmit: true,
      response: `reply ${id}`,
      componentStateIdReplyingTo: 1,
      ...studentData
    }
  };
}

function shownReplies(): string[] {
  return [...fixture.nativeElement.querySelectorAll('.comment')].map(
    (comment: HTMLElement) =>
      `${comment.textContent.match(/reply \d+/)[0]}@${comment.style.getPropertyValue('--reply-depth')}`
  );
}

function query(selector: string): HTMLElement {
  return fixture.nativeElement.querySelector(selector);
}

function emitted(): any[] {
  const sent = [];
  component.submitButtonClicked.subscribe((reply: any) => sent.push(reply));
  return sent;
}

function flatDiscussion() {
  describe('a discussion where replying to a comment is off', () => {
    beforeEach(() => renderThread([threadReply(2, 'A'), threadReply(3, 'B')], 'student', 1));

    it('offers only the box under the post, as before', () => {
      expandThread();
      expect(query('.reply-to-button')).toBeNull();
      expect(query('.new-reply .new-reply-input').getAttribute('placeholder')).toEqual(
        'Add Comment'
      );
      expect(shownReplies()).toEqual(['reply 2@0', 'reply 3@0']);
    });

    it('shows only the latest reply while collapsed', () => {
      expect(shownReplies()).toEqual(['reply 3@0']);
    });
  });
}

function replyToAReply() {
  describe('replying to a reply', () => {
    beforeEach(() => renderThread([threadReply(2, 'Anonymous Lion')]));

    function openReplyBox(): HTMLTextAreaElement {
      query('.reply-to-button').click();
      fixture.detectChanges();
      return query('.inline-reply .new-reply-input') as HTMLTextAreaElement;
    }

    it('opens a box inside the chosen reply, under its text', () => {
      const box = openReplyBox();
      expect(box.closest('.comment').textContent).toContain('reply 2');
      expect(box.getAttribute('placeholder')).toEqual('Reply to Anonymous Lion');
    });

    it('sends the reply as an answer to the chosen reply and closes the box', () => {
      const sent = emitted();
      openReplyBox();
      component['inlineReplyTexts'].set(2, 'Chlorophyll breaks down');
      component['replyEntered'](
        new KeyboardEvent('keydown', { key: 'Enter' }),
        component.response.replies[0]
      );
      fixture.detectChanges();
      expect(sent).toEqual([
        {
          text: 'Chlorophyll breaks down',
          threadRootId: 1,
          directReplyToId: 2,
          authorUserIds: []
        }
      ]);
      expect(query('.inline-reply')).toBeNull();
    });

    it('keeps the text of a box that was canceled for the next time it opens', async () => {
      openReplyBox();
      component['inlineReplyTexts'].set(2, 'half a thought');
      query('.cancel-reply-button').click();
      fixture.detectChanges();
      expect(query('.inline-reply')).toBeNull();
      const box = openReplyBox();
      await fixture.whenStable();
      expect(box.value).toEqual('half a thought');
    });

    it('returns focus to the Reply button when the box is canceled', fakeAsync(() => {
      openReplyBox();
      tick();
      query('.cancel-reply-button').click();
      fixture.detectChanges();
      expect(document.activeElement).toBe(query('.reply-to-button'));
    }));

    it('does not offer replying while grading or when the discussion is locked', () => {
      renderThread([threadReply(2, 'Anonymous Lion')], 'grading');
      expect(query('.reply-to-button')).toBeNull();
      renderThread([threadReply(2, 'Anonymous Lion')]);
      component.isDisabled = true;
      fixture.detectChanges();
      expect(query('.reply-to-button')).toBeNull();
      expect(query('.new-reply')).toBeNull();
    });

    it('does not offer replying to a reply at the deepest level allowed', () => {
      renderThread(
        [threadReply(2, 'A'), threadReply(3, 'B', { [DIRECT_REPLY_FIELD]: 2 })],
        'student',
        2
      );
      expandThread();
      expect(fixture.nativeElement.querySelectorAll('.reply-to-button').length).toEqual(1);
      expect(component['canReplyTo'](component.response.replies[1])).toBeFalse();
    });

    it('offers no reply in a branch whose answered reply was hidden by the teacher', () => {
      // Students are not sent hidden replies: 3 is hidden, 4 answered it and 5 answered 4.
      renderThread(
        [
          threadReply(2, 'A'),
          threadReply(4, 'C', { [DIRECT_REPLY_FIELD]: 3 }),
          threadReply(5, 'D', { [DIRECT_REPLY_FIELD]: 4 })
        ],
        'student',
        5
      );
      expandThread();
      const [a, c, d] = component.response.replies;
      expect(component['canReplyTo'](a)).toBeTrue();
      expect(component['canReplyTo'](c)).toBeFalse();
      expect(component['canReplyTo'](d)).toBeFalse();
      expect(shownReplies()).toEqual(['reply 2@0', 'reply 4@0', 'reply 5@1']);
    });
  });
}

function threadAsATree() {
  describe('the thread as a tree', () => {
    const replies = () => [
      threadReply(2, 'A'),
      threadReply(3, 'B', { [DIRECT_REPLY_FIELD]: 2 }),
      threadReply(4, 'C'),
      threadReply(5, 'D', { [DIRECT_REPLY_FIELD]: 3 })
    ];

    it('draws each reply under the one it answers, indented by its depth', () => {
      renderThread(replies());
      expandThread();
      expect(shownReplies()).toEqual(['reply 2@0', 'reply 3@1', 'reply 5@2', 'reply 4@0']);
    });

    it('shows the latest reply with the one it answers while collapsed', () => {
      renderThread(replies());
      expect(shownReplies()).toEqual(['reply 3@0', 'reply 5@1']);
    });

    it('draws replies saved deeper than the depth now allowed at their depth', () => {
      renderThread(replies(), 'student', 1);
      expandThread();
      expect(shownReplies()).toEqual(['reply 2@0', 'reply 3@1', 'reply 5@2', 'reply 4@0']);
    });
  });
}

function directReplyLabel() {
  describe('direct reply label', () => {
    function labels(): string[] {
      return [...fixture.nativeElement.querySelectorAll('.direct-reply-label')].map(
        (label: HTMLElement) => label.textContent.replace('subdirectory_arrow_right', '').trim()
      );
    }

    it('names the reply being answered by its displayed name', () => {
      renderThread([
        threadReply(2, 'Anonymous Lion'),
        threadReply(3, 'Anonymous Bear', { [DIRECT_REPLY_FIELD]: 2 })
      ]);
      expandThread();
      expect(labels()).toEqual(['Replying to @Anonymous Lion']);
    });

    it('does not label a reply to the post', () => {
      renderThread([threadReply(2, 'Anonymous Lion'), threadReply(3, 'Anonymous Bear')]);
      expandThread();
      expect(labels()).toEqual([]);
    });

    it('says without naming anyone that the reply being answered is not shown', () => {
      renderThread([threadReply(3, 'Anonymous Bear', { [DIRECT_REPLY_FIELD]: 2 })]);
      expect(labels()).toEqual(['The comment this replies to is no longer shown']);
    });

    it('does not say the reply being answered is gone while grading one team', () => {
      renderThread([threadReply(3, 'Anonymous Bear', { [DIRECT_REPLY_FIELD]: 2 })], 'grading');
      expect(labels()).toEqual(['Replying to a comment not shown here']);
    });
  });
}

function teamAuthors() {
  describe('a team choosing who wrote a reply', () => {
    const members = [
      { id: 5, name: 'Amy' },
      { id: 6, name: 'Bo' }
    ];
    let sent: any[];

    beforeEach(() => {
      renderThread([threadReply(2, 'Anonymous Lion')]);
      component.authorRequirement = { kind: 'choose', members };
      component.activeEditorId = 1;
      component.response.replyText = 'Me too';
      sent = emitted();
      fixture.detectChanges();
    });

    function pressEnter(): void {
      component['replyEntered'](new KeyboardEvent('keydown', { key: 'Enter' }));
      fixture.detectChanges();
    }

    it('shows who will be recorded only beside the reply box in use', () => {
      expect(fixture.nativeElement.querySelectorAll('discussion-author-picker').length).toEqual(1);
      component.activeEditorId = 99;
      fixture.detectChanges();
      expect(query('discussion-author-picker')).toBeNull();
    });

    it('asks for the authors only after a reply is sent without them, and keeps the reply', () => {
      expect(query('[role="alert"]')).toBeNull();
      pressEnter();
      expect(sent).toEqual([]);
      expect(component.response.replyText).toEqual('Me too');
      expect(query('[role="alert"]').textContent).toContain('Choose who wrote this');
    });

    it('sends the authors chosen at the moment of sending', () => {
      component.selectedAuthors = [6];
      pressEnter();
      expect(sent[0].authorUserIds).toEqual([6]);
      component.selectedAuthors.push(5);
      expect(sent[0].authorUserIds).toEqual([6]);
    });

    it('does not show the picker to a student working alone', () => {
      component.authorRequirement = { kind: 'single', userId: 5 };
      fixture.detectChanges();
      expect(query('discussion-author-picker')).toBeNull();
      pressEnter();
      expect(sent.length).toEqual(1);
    });
  });
}

function hiddenWhileGrading() {
  describe('a post the students do not see, shown to the teacher while grading', () => {
    const flag = (studentWorkId: number, action: string, serverSaveTime: number) => ({
      type: 'inappropriateFlag',
      studentWorkId,
      serverSaveTime,
      data: { action }
    });

    function markers(): string[] {
      return [...fixture.nativeElement.querySelectorAll('.hidden-post')].map((marker) =>
        marker.textContent.trim()
      );
    }

    it('marks a reply hidden itself and the replies hidden with their root apart', () => {
      const hiddenReply = {
        ...threadReply(2, 'Bob'),
        latestInappropriateFlagAnnotation: flag(2, 'Delete', 5)
      };
      renderThread([hiddenReply, threadReply(3, 'Cat')], 'grading');
      expandThread();
      expect(markers()).toEqual(['Hidden from students']);

      component.response.latestInappropriateFlagAnnotation = flag(1, 'Delete', 6);
      fixture.detectChanges();
      expect(markers()).toEqual([
        'Hidden from students',
        'Hidden from students',
        'Hidden from students with its thread'
      ]);
    });

    it('marks nothing once the teacher restores the post', () => {
      renderThread([threadReply(2, 'Bob')], 'grading');
      component.response.latestInappropriateFlagAnnotation = flag(1, 'Undo Delete', 7);
      fixture.detectChanges();
      expect(markers()).toEqual([]);
    });

    it('marks nothing for students, who are not sent hidden posts', () => {
      renderThread([threadReply(2, 'Bob')], 'student');
      component.response.latestInappropriateFlagAnnotation = flag(1, 'Delete', 6);
      fixture.detectChanges();
      expect(markers()).toEqual([]);
    });

    it('marks nothing in a discussion where replying to a comment is off, as before', () => {
      renderThread([threadReply(2, 'Bob')], 'grading', 1);
      component.response.latestInappropriateFlagAnnotation = flag(1, 'Delete', 6);
      fixture.detectChanges();
      expect(markers()).toEqual([]);
    });
  });
}

function replyFromAlert() {
  describe('a reply opened from an alert', () => {
    function highlight(replyId: number): void {
      fixture.componentRef.setInput('highlightedReply', { replyId });
      fixture.detectChanges();
    }

    it('expands the thread, then focuses and labels the reply', fakeAsync(() => {
      renderThread([threadReply(2, 'Bob'), threadReply(3, 'Cat')]);
      expect(shownReplies()).toEqual(['reply 3@0']);
      highlight(2);
      tick();
      expect(shownReplies()).toEqual(['reply 2@0', 'reply 3@0']);
      const reply = query('.alert-reply');
      expect(reply.textContent).toContain('Reply from your alert');
      expect(reply.textContent).toContain('reply 2');
      expect(document.activeElement).toBe(reply);
    }));

    it('focuses a reply highlighted as the thread is first drawn', fakeAsync(() => {
      fixture = TestBed.createComponent(ClassResponse);
      component = fixture.componentInstance;
      component.response = {
        id: 1,
        usernames: 'Anonymous Tiger',
        studentData: { isSubmit: true, response: 'Why?' },
        replies: [threadReply(2, 'Bob'), threadReply(3, 'Cat')]
      };
      component.highlightedReply = { replyId: 2 };
      fixture.detectChanges();
      tick();
      expect(document.activeElement).toBe(query('.alert-reply'));
    }));

    it('asks to clear the highlight once focus leaves the reply', fakeAsync(() => {
      renderThread([threadReply(2, 'Bob'), threadReply(3, 'Cat')]);
      const cleared = spyOn(component.highlightCleared, 'emit');
      highlight(2);
      tick();
      query('.alert-reply').dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
      expect(cleared).toHaveBeenCalledTimes(1);
    }));
  });
}
