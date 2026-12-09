import { fakeAsync, tick } from '@angular/core/testing';
import { NotificationService } from '../../../../services/notificationService';
import { TeacherProjectService } from '../../../../services/teacherProjectService';
import { NodeAdvancedJsonAuthoringComponent } from './node-advanced-json-authoring.component';

describe('NodeAdvancedJsonAuthoringComponent', () => {
  let component: NodeAdvancedJsonAuthoringComponent;
  let notificationService: jasmine.SpyObj<NotificationService>;
  let projectService: jasmine.SpyObj<TeacherProjectService>;

  beforeEach(() => {
    notificationService = jasmine.createSpyObj<NotificationService>('NotificationService', [
      'showJSONInvalidMessage',
      'showJSONValidMessage'
    ]);
    projectService = jasmine.createSpyObj<TeacherProjectService>('TeacherProjectService', [
      'setNode',
      'saveProject',
      'refreshProject'
    ]);
    projectService.saveProject.and.returnValue(Promise.resolve());

    component = new NodeAdvancedJsonAuthoringComponent(notificationService, projectService);
    component.node = { id: 'step1' };
    component.ngOnInit();
  });

  afterEach(() => {
    component.ngOnDestroy();
  });

  it('should report JSON validity as the text changes', () => {
    const validityChanged = jasmine.createSpy('validityChanged');
    component.jsonValidityChanged.subscribe(validityChanged);

    component['nodeContentJSONStringChanged']('{"id":"step1"}');
    expect(component['isNodeJSONValid']).toBeTrue();
    expect(validityChanged).toHaveBeenCalledWith(true);

    component['nodeContentJSONStringChanged']('{"id":');
    expect(component['isNodeJSONValid']).toBeFalse();
    expect(validityChanged).toHaveBeenCalledWith(false);
  });

  it('should save valid JSON after the existing one-second debounce', fakeAsync(() => {
    const json = '{"id":"step1","title":"updated"}';
    component['nodeContentJSONStringChanged'](json);

    tick(999);
    expect(projectService.saveProject).not.toHaveBeenCalled();

    tick(1);
    expect(projectService.setNode).toHaveBeenCalledWith('step1', JSON.parse(json));
    expect(projectService.saveProject).toHaveBeenCalled();
  }));

  it('should not save when invalid JSON replaces a pending valid edit', fakeAsync(() => {
    component['nodeContentJSONStringChanged']('{"id":"step1","title":"updated"}');
    tick(500);
    component['nodeContentJSONStringChanged']('{"id":');

    tick(1000);
    expect(projectService.setNode).not.toHaveBeenCalled();
    expect(projectService.saveProject).not.toHaveBeenCalled();
    expect(notificationService.showJSONInvalidMessage).toHaveBeenCalled();
  }));
});
