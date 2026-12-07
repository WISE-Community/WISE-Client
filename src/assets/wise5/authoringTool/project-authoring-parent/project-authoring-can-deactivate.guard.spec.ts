import { NotificationService } from '../../services/notificationService';
import { ProjectAuthoringCanDeactivateGuard } from './project-authoring-can-deactivate.guard';

describe('ProjectAuthoringCanDeactivateGuard', () => {
  let notificationService: jasmine.SpyObj<NotificationService>;
  let guard: ProjectAuthoringCanDeactivateGuard;

  beforeEach(() => {
    notificationService = jasmine.createSpyObj<NotificationService>('NotificationService', [
      'hasInvalidJSONEditors',
      'confirmLeavingInvalidJSON'
    ]);
    guard = new ProjectAuthoringCanDeactivateGuard(notificationService);
  });

  it('allows navigation when there is no invalid JSON', () => {
    notificationService.hasInvalidJSONEditors.and.returnValue(false);
    expect(guard.canDeactivate()).toBe(true);
  });

  it('stays on the page when the user declines to leave invalid JSON', () => {
    notificationService.hasInvalidJSONEditors.and.returnValue(true);
    notificationService.confirmLeavingInvalidJSON.and.returnValue(false);

    expect(guard.canDeactivate()).toBe(false);
  });

  it('allows navigation when the user confirms leaving invalid JSON', () => {
    notificationService.hasInvalidJSONEditors.and.returnValue(true);
    notificationService.confirmLeavingInvalidJSON.and.returnValue(true);

    expect(guard.canDeactivate()).toBe(true);
  });
});
