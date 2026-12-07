import { NotificationService } from '../../services/notificationService';
import { NotifyAuthorService } from '../../services/notifyAuthorService';
import { ProjectAuthoringParentComponent } from './project-authoring-parent.component';

describe('ProjectAuthoringParentComponent', () => {
  let notificationService: jasmine.SpyObj<NotificationService>;
  let notifyAuthorService: jasmine.SpyObj<NotifyAuthorService>;
  let component: ProjectAuthoringParentComponent;
  let originalOnBeforeUnload: Window['onbeforeunload'];

  beforeEach(() => {
    originalOnBeforeUnload = window.onbeforeunload;
    notificationService = jasmine.createSpyObj('NotificationService', ['hasInvalidJSONEditors']);
    notifyAuthorService = jasmine.createSpyObj('NotifyAuthorService', ['editBegin', 'editEnd']);
    component = new ProjectAuthoringParentComponent(notifyAuthorService, notificationService);
    component['projectId'] = 1;
    component.ngOnInit();
  });

  afterEach(() => {
    window.onbeforeunload = originalOnBeforeUnload;
  });

  it('prevents unloading when invalid JSON editors remain', () => {
    testUnloadingDependingOnInvalidJSONEditors(true);
  });

  it('allows unloading when no invalid JSON editors remain', () => {
    testUnloadingDependingOnInvalidJSONEditors(false);
  });

  function testUnloadingDependingOnInvalidJSONEditors(hasInvalidEditors: boolean): void {
    notificationService.hasInvalidJSONEditors.and.returnValue(hasInvalidEditors);
    const event = new Event('beforeunload', { cancelable: true }) as BeforeUnloadEvent;
    window.onbeforeunload?.call(window, event);
    expect(event.defaultPrevented).toBe(hasInvalidEditors);
  }
});
