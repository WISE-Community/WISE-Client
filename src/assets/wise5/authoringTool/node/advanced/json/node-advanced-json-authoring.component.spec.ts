import { fakeAsync, flushMicrotasks, tick } from '@angular/core/testing';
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

  it('should treat formatting differences as unsaved changes and undo without saving', () => {
    const savedJSONString = component['savedNodeContentJSONString'];
    const differentlyFormattedJSON = '{"id":"step1"}';

    expect(component['hasUnsavedNodeJSONChanges']()).toBeFalse();
    component['nodeContentJSONStringChanged'](differentlyFormattedJSON);

    expect(component['hasUnsavedNodeJSONChanges']()).toBeTrue();
    component['undoNodeJSONChanges']();

    expect(component['nodeContentJSONString']).toBe(savedJSONString);
    expect(component['hasUnsavedNodeJSONChanges']()).toBeFalse();
    expect(projectService.setNode).toHaveBeenCalledWith('step1', JSON.parse(savedJSONString));
    expect(projectService.saveProject).not.toHaveBeenCalled();
  });

  it('should advance the undo snapshot only after a successful save', async () => {
    const updatedJSON = '{"id":"step1","title":"updated"}';
    projectService.saveProject.and.returnValue(Promise.resolve({ status: 'success' }));
    component['nodeContentJSONStringChanged'](updatedJSON);

    await component['saveJSON'](updatedJSON);

    expect(component['savedNodeContentJSONString']).toBe(updatedJSON);
    expect(component['hasUnsavedNodeJSONChanges']()).toBeFalse();
  });

  it('should restore in-memory node data after a failed save', async () => {
    const savedJSONString = component['savedNodeContentJSONString'];
    const failedJSON = '{"id":"step1","title":"failed"}';
    projectService.saveProject.and.returnValue(Promise.resolve({ status: 'error' }));
    component['nodeContentJSONStringChanged'](failedJSON);

    await component['saveJSON'](failedJSON);
    component['undoNodeJSONChanges']();

    expect(component['savedNodeContentJSONString']).toBe(savedJSONString);
    expect(component['nodeContentJSONString']).toBe(savedJSONString);
    expect(component['node']).toEqual(JSON.parse(savedJSONString));
    expect(projectService.setNode).toHaveBeenCalledWith('step1', JSON.parse(savedJSONString));
  });

  it('should not advance the undo snapshot when a save is rejected', async () => {
    const savedJSONString = component['savedNodeContentJSONString'];
    projectService.saveProject.and.returnValue(Promise.reject(new Error('save failed')));
    const rejectedJSON = '{"id":"step1","title":"rejected"}';
    component['nodeContentJSONStringChanged'](rejectedJSON);

    await expectAsync(component['saveJSON'](rejectedJSON)).toBeRejected();

    expect(component['savedNodeContentJSONString']).toBe(savedJSONString);
  });

  it('should not save a debounced edit after undo', fakeAsync(() => {
    component['nodeContentJSONStringChanged']('{"id":"step1","title":"pending"}');
    tick(500);

    component['undoNodeJSONChanges']();
    tick(1000);
    flushMicrotasks();

    expect(projectService.saveProject).not.toHaveBeenCalled();
  }));
});
