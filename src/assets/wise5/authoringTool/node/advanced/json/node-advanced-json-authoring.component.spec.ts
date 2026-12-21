import { fakeAsync, tick } from '@angular/core/testing';
import { NotificationService } from '../../../../services/notificationService';
import { TeacherProjectService } from '../../../../services/teacherProjectService';
import { NodeAdvancedJsonAuthoringComponent } from './node-advanced-json-authoring.component';

const validUpdatedJSON = '{"id":"step1","title":"updated"}';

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

    setValidJSON();
    expect(component['isNodeJSONValid']).toBeTrue();
    expect(validityChanged).toHaveBeenCalledWith(true);

    setInvalidJSON();
    expect(component['isNodeJSONValid']).toBeFalse();
    expect(validityChanged).toHaveBeenCalledWith(false);
  });

  it('should save valid JSON after the existing one-second debounce', fakeAsync(() => {
    setValidJSON();

    tick(999);
    expect(projectService.saveProject).not.toHaveBeenCalled();

    tick(1);
    expect(projectService.setNode).toHaveBeenCalledWith('step1', JSON.parse(validUpdatedJSON));
    expect(projectService.saveProject).toHaveBeenCalled();
  }));

  it('should not save when invalid JSON replaces a pending valid edit', fakeAsync(() => {
    setValidJSON();
    tick(500);
    setInvalidJSON();

    tick(1000);
    expect(projectService.setNode).not.toHaveBeenCalled();
    expect(projectService.saveProject).not.toHaveBeenCalled();
    expect(notificationService.showJSONInvalidMessage).toHaveBeenCalled();
  }));

  it('should undo invalid JSON changes', () => {
    const savedJSONString = component['savedNodeContentJSONString'];
    setInvalidJSON();
    component['undoNodeJSONChanges']();

    expect(component['nodeContentJSONString']).toBe(savedJSONString);
    expect(projectService.saveProject).not.toHaveBeenCalled();
  });

  it('should advance the undo snapshot only after a successful save', async () => {
    projectService.saveProject.and.returnValue(Promise.resolve({ status: 'success' }));
    setValidJSON();

    await component['saveJSON'](validUpdatedJSON);

    expect(component['savedNodeContentJSONString']).toBe(validUpdatedJSON);
    expect(component['hasUnsavedNodeJSONChanges']()).toBeFalse();
  });

  it('should not advance the undo snapshot when a save is rejected', async () => {
    const savedJSONString = component['savedNodeContentJSONString'];
    projectService.saveProject.and.returnValue(Promise.reject(new Error('save failed')));
    const rejectedJSON = '{"id":"step1","title":"rejected"}';
    setJSON(rejectedJSON);

    await expectAsync(component['saveJSON'](rejectedJSON)).toBeRejected();

    expect(component['savedNodeContentJSONString']).toBe(savedJSONString);
  });

  function setValidJSON(): void {
    setJSON(validUpdatedJSON);
  }

  function setInvalidJSON(): void {
    setJSON('{');
  }

  function setJSON(json: string): void {
    component['nodeContentJSONStringChanged'](json);
  }
});
