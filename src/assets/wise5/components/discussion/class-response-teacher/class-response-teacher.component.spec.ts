import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ClassResponseTeacherComponent } from './class-response-teacher.component';
import { MockComponent, MockProvider } from 'ng-mocks';
import { SaveTimeMessageComponent } from '../../../common/save-time-message/save-time-message.component';
import { ConfigService } from '../../../services/configService';
import { provideRouter } from '@angular/router';
import { DIRECT_REPLY_FIELD } from '../domain/directReply';

let fixture: ComponentFixture<ClassResponseTeacherComponent>;
let component: ClassResponseTeacherComponent;

describe('ClassResponseTeacherComponent', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ClassResponseTeacherComponent, MockComponent(SaveTimeMessageComponent)],
      providers: [MockProvider(ConfigService), provideRouter([])]
    }).compileComponents();

    fixture = TestBed.createComponent(ClassResponseTeacherComponent);
    component = fixture.componentInstance;
    component.response = createResponse('Hello World');
    fixture.detectChanges();
  });

  isHidden();
  visiblePost();
  hiddenPost();
  visibleReply();
  hiddenReply();
  hiddenParentReply();
  hidePost();
  showPost();
  teacherPresentationSelection();
  presentationDirectReplyLabel();
});

function presentationDirectReplyLabel() {
  describe('direct reply label in presentation', () => {
    function present(selectedIds: number[]): void {
      fixture = TestBed.createComponent(ClassResponseTeacherComponent);
      component = fixture.componentInstance;
      component.mode = 'presentation';
      component.studentNamesDisplayMode = 'show' as any;
      component.presentationSelectedIds = new Set(selectedIds);
      const threadReply = (id: number, usernames: string, studentData: any = {}) => ({
        ...createReply(),
        id,
        usernames,
        studentData: {
          isSubmit: true,
          response: '',
          componentStateIdReplyingTo: 200,
          ...studentData
        }
      });
      component.response = {
        ...createResponse('Parent Post', [
          threadReply(201, 'Student X'),
          threadReply(202, 'Student Y', { [DIRECT_REPLY_FIELD]: 201 })
        ]),
        id: 200
      };
      fixture.detectChanges();
    }

    it('should name the author of a reply that is also presented', () => {
      present([200, 201, 202]);
      expect(queryText('.direct-reply-label')).toContain('Replying to @Student X');
    });

    it('should not name the author of a reply the teacher did not present', () => {
      present([200, 202]);
      expect(queryText('.direct-reply-label')).not.toContain('Student X');
      expect(queryText('.direct-reply-label')).toContain('Replying to a comment not shown here');
    });
  });
}

function createResponse(text: string = '', replies: any[] = []): any {
  return {
    workgroupId: 1,
    usernames: 'Student A',
    serverSaveTime: Date.now(),
    studentData: { response: text, responseTextHTML: text, attachments: [] },
    replies,
    latestInappropriateFlagAnnotation: null
  };
}

function createReply(text: string = ''): any {
  return {
    workgroupId: 2,
    usernames: 'Student B',
    serverSaveTime: Date.now(),
    studentData: { response: text, responseHTML: text },
    latestInappropriateFlagAnnotation: null
  };
}

function hiddenAnnotation(): any {
  return { data: { action: 'Delete' } };
}

function queryText(selector: string): string {
  return fixture.nativeElement.querySelector(selector)?.textContent?.trim() ?? '';
}

function query(selector: string): HTMLElement | null {
  return fixture.nativeElement.querySelector(selector);
}

function isHidden() {
  describe('isHidden', () => {
    it('returns false when latestInappropriateFlagAnnotation is null', () => {
      const post = createResponse();
      expect(component['isHidden'](post)).toBe(false);
    });

    it('returns false when latestInappropriateFlagAnnotation data is null', () => {
      const post = createResponse();
      post.latestInappropriateFlagAnnotation = { data: null };
      expect(component['isHidden'](post)).toBe(false);
    });

    it('returns false when action is not Delete', () => {
      const post = createResponse();
      post.latestInappropriateFlagAnnotation = { data: { action: 'Flag' } };
      expect(component['isHidden'](post)).toBe(false);
    });

    it('returns true when latestInappropriateFlagAnnotation action is Delete', () => {
      const post = createResponse();
      post.latestInappropriateFlagAnnotation = hiddenAnnotation();
      expect(component['isHidden'](post)).toBe(true);
    });
  });
}

function visiblePost() {
  describe('visible post', () => {
    it('renders post content', () => {
      expect(queryText('.post')).toBe('Hello World');
    });

    it('includes a hide button', () => {
      const btn = query('button[mattooltip="Hide from students"]');
      expect(btn).not.toBeNull();
    });

    it('does not wrap the post in a <details> element', () => {
      expect(query('details')).toBeNull();
    });
  });
}

function hiddenPost() {
  describe('hidden post', () => {
    beforeEach(() => {
      component.response = createResponse('Hidden content');
      component.response.latestInappropriateFlagAnnotation = hiddenAnnotation();
      fixture.detectChanges();
    });

    it('wraps the post in a <details> element', () => {
      expect(query('details')).not.toBeNull();
    });

    it('shows hidden post message', () => {
      expect(queryText('summary')).toContain('This post is hidden from students.');
    });

    it('includes a show button', () => {
      const btn = query('button[mattooltip="Show to students"]');
      expect(btn).not.toBeNull();
    });
  });
}

function visibleReply() {
  describe('visible reply on a visible post', () => {
    let reply: any;

    beforeEach(() => {
      reply = createReply('Reply text');
      component.response.replies = [reply];
      component['repliesToShow'] = [reply];
      component['updateReplyEntries']();
      fixture.detectChanges();
    });

    it('shows reply content without a <details> wrapper', () => {
      expect(query('.comment details')).toBeNull();
    });

    it('renders the reply content', () => {
      expect(queryText('.comment')).toContain('Reply text');
    });

    it('includes a hide button', () => {
      const btn = query('.comment button[mattooltip="Hide from students"]');
      expect(btn).not.toBeNull();
    });
  });
}

function hiddenReply() {
  describe('hidden reply on a visible post', () => {
    let reply: any;

    beforeEach(() => {
      reply = createReply('Hidden reply');
      reply.latestInappropriateFlagAnnotation = hiddenAnnotation();
      component.response.replies = [reply];
      component['repliesToShow'] = [reply];
      component['updateReplyEntries']();
      fixture.detectChanges();
    });

    it('wraps the reply in a <details> element', () => {
      expect(query('.comment details')).not.toBeNull();
    });

    it('shows comment hidden message', () => {
      expect(queryText('.comment summary')).toContain('This comment is hidden from students.');
    });

    it('includes a show button', () => {
      const btn = query('.comment button[mattooltip="Show to students"]');
      expect(btn).not.toBeNull();
    });
  });
}

function hiddenParentReply() {
  describe('hidden parent post', () => {
    let reply: any;

    beforeEach(() => {
      reply = createReply('Reply on hidden post');
      component.response = createResponse('Hidden post content', [reply]);
      component.response.latestInappropriateFlagAnnotation = hiddenAnnotation();
      component['repliesToShow'] = [reply];
      component['updateReplyEntries']();
      fixture.detectChanges();
    });

    it('wraps replies in a <details> element', () => {
      const detailsEls = fixture.nativeElement.querySelectorAll('.comment details');
      expect(detailsEls.length).toBeGreaterThan(0);
    });

    it('shows parent hidden message on replies', () => {
      expect(queryText('.comment summary')).toContain(
        'Comment hidden because parent post is hidden.'
      );
    });

    it('does not include a show button on replies', () => {
      const btn = query('.comment button[mattooltip="Show to students"]');
      expect(btn).toBeNull();
    });
  });
}

function hidePost() {
  describe('hidePost', () => {
    it('emits hidePostEvent after confirmation', () => {
      spyOn(window, 'confirm').and.returnValue(true);
      const spy = spyOn(component.hidePostEvent, 'emit');
      component['hidePost'](component.response);
      expect(spy).toHaveBeenCalledWith(component.response);
    });

    it('does not emit hidePostEvent when confirmation is cancelled', () => {
      spyOn(window, 'confirm').and.returnValue(false);
      const spy = spyOn(component.hidePostEvent, 'emit');
      component['hidePost'](component.response);
      expect(spy).not.toHaveBeenCalled();
    });
  });
}

function showPost() {
  describe('showPost', () => {
    it('emits showPostEvent after confirmation', () => {
      spyOn(window, 'confirm').and.returnValue(true);
      const spy = spyOn(component.showPostEvent, 'emit');
      component['showPost'](component.response);
      expect(spy).toHaveBeenCalledWith(component.response);
    });

    it('does not emit showPostEvent when confirmation is cancelled', () => {
      spyOn(window, 'confirm').and.returnValue(false);
      const spy = spyOn(component.showPostEvent, 'emit');
      component['showPost'](component.response);
      expect(spy).not.toHaveBeenCalled();
    });
  });
}

function teacherPresentationSelection() {
  describe('presentation selection', () => {
    let mockStore: any;

    beforeEach(() => {
      const selected = new Set<number>();
      mockStore = {
        selectedIds: () => selected,
        isSelected: (id: number) => selected.has(id),
        select: (id: number) => selected.add(id),
        deselect: (id: number) => selected.delete(id),
        selectMultiple: (ids: number[]) => ids.forEach((id) => selected.add(id)),
        deselectMultiple: (ids: number[]) => ids.forEach((id) => selected.delete(id))
      };
      component.presentationStore = mockStore;
      component.selectable = true;
      component.response = {
        ...createResponse('Parent Post', [
          { id: 201, ...createReply('Reply 1') },
          { id: 202, ...createReply('Reply 2') }
        ]),
        id: 200
      };
      fixture.detectChanges();
    });

    it('checking parent selects only parent', () => {
      component['onParentCheckboxChange']();
      expect(mockStore.isSelected(200)).toBeTrue();
      expect(mockStore.isSelected(201)).toBeFalse();
      expect(mockStore.isSelected(202)).toBeFalse();
      expect(component['isParentCheckboxDisabled']()).toBeFalse();
    });

    it('unchecking parent deselects parent and comments', () => {
      mockStore.select(200);
      mockStore.select(201);
      component['onParentCheckboxChange']();
      expect(mockStore.isSelected(200)).toBeFalse();
      expect(mockStore.isSelected(201)).toBeFalse();
      expect(mockStore.isSelected(202)).toBeFalse();
    });

    it('checking comment selects comment and parent, and locks parent checkbox', () => {
      const reply = component.response.replies[0];
      component['onReplyCheckboxChange'](reply);
      expect(mockStore.isSelected(201)).toBeTrue();
      expect(mockStore.isSelected(200)).toBeTrue();
      expect(component['isParentCheckboxDisabled']()).toBeTrue();
    });

    it('unchecking comment deselects comment and unlocks parent if no other comments selected', () => {
      const reply = component.response.replies[0];
      component['onReplyCheckboxChange'](reply);
      expect(component['isParentCheckboxDisabled']()).toBeTrue();

      component['onReplyCheckboxChange'](reply);
      expect(mockStore.isSelected(201)).toBeFalse();
      expect(mockStore.isSelected(200)).toBeTrue(); // parent remains selected
      expect(component['isParentCheckboxDisabled']()).toBeFalse();
    });
  });
}
