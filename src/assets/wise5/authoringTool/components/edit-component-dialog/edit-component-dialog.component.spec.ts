import { fakeAsync, tick } from '@angular/core/testing';
import { MatDialogRef } from '@angular/material/dialog';
import { EditComponentJsonComponent } from '../../../../../app/authoring-tool/edit-component-json/edit-component-json.component';
import { Component as WISEComponent } from '../../../common/Component';
import { Node } from '../../../common/Node';
import { ThemeSettings } from '../../../common/ThemeSettings';
import { ComponentInfoService } from '../../../services/componentInfoService';
import { NotificationService } from '../../../services/notificationService';
import { TeacherProjectService } from '../../../services/teacherProjectService';
import { EditComponentDialogComponent } from './edit-component-dialog.component';

describe('EditComponentDialogComponent', () => {
  it('confirms closing when its separately constructed JSON editor is invalid', fakeAsync(() => {
    const content = { id: 'component1', type: 'OpenResponse' };
    const node = jasmine.createSpyObj<Node>('Node', ['getComponentIndex', 'replaceComponent']);
    node.getComponentIndex.and.returnValue(0);
    const projectService = jasmine.createSpyObj<TeacherProjectService>('TeacherProjectService', [
      'getNode',
      'getThemeSettings'
    ]);
    projectService.getNode.and.returnValue(node);
    projectService.getThemeSettings.and.returnValue(new ThemeSettings());
    const notification = new NotificationService(null, null, null, null, null);
    const dialogRef = jasmine.createSpyObj<MatDialogRef<EditComponentDialogComponent>>(
      'MatDialogRef',
      ['close']
    );
    const dialog = new EditComponentDialogComponent(
      new ComponentInfoService(),
      { componentContent: content, nodeId: 'node1' },
      projectService,
      notification,
      dialogRef
    );
    const editor = new EditComponentJsonComponent(notification, projectService);
    editor.component = new WISEComponent(content, 'node1');
    editor.ngOnInit();
    editor['jsonChanged'].next('{ invalid JSON');
    tick(1000);
    dialog['advancedMode'] = true;
    const confirm = spyOn(window, 'confirm').and.returnValue(false);

    dialog['closeDialog']();

    expect(confirm).toHaveBeenCalledTimes(1);
    expect(dialogRef.close).not.toHaveBeenCalled();
    editor.ngOnDestroy();
  }));
});
