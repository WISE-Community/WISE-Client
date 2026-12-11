import { Component as AngularComponent } from '@angular/core';
import { ComponentFixture, fakeAsync, flushMicrotasks, TestBed, tick } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Component as WISEComponent } from '../../../assets/wise5/common/Component';
import { Node } from '../../../assets/wise5/common/Node';
import { NotificationService } from '../../../assets/wise5/services/notificationService';
import { TeacherProjectService } from '../../../assets/wise5/services/teacherProjectService';
import { EditComponentAdvancedSharedModule } from '../edit-component-advanced/edit-component-advanced-shared.module';
import { EditComponentJsonComponent } from './edit-component-json.component';

@AngularComponent({
  imports: [EditComponentAdvancedSharedModule],
  template: `
    <mat-tab-group [selectedIndex]="2">
      <mat-tab label="General">General settings</mat-tab>
      <mat-tab label="Visibility">Visibility settings</mat-tab>
      <mat-tab label="JSON">
        <edit-component-json [component]="component" />
      </mat-tab>
    </mat-tab-group>
  `
})
class TestHostComponent {
  component: WISEComponent;
}

describe('EditComponentJsonComponent', () => {
  let fixture: ComponentFixture<TestHostComponent>;
  let notificationService: jasmine.SpyObj<NotificationService>;
  let projectService: jasmine.SpyObj<TeacherProjectService>;
  let node: Node;
  let replaceComponent: jasmine.Spy;

  beforeEach(async () => {
    notificationService = jasmine.createSpyObj<NotificationService>('NotificationService', [
      'showJSONInvalidMessage',
      'showJSONValidMessage'
    ]);
    projectService = jasmine.createSpyObj<TeacherProjectService>('TeacherProjectService', [
      'getNode',
      'saveProject'
    ]);
    node = new Node();
    replaceComponent = spyOn(node, 'replaceComponent');
    projectService.getNode.and.returnValue(node);
    projectService.saveProject.and.returnValue(Promise.resolve());

    await TestBed.configureTestingModule({
      imports: [TestHostComponent],
      providers: [
        { provide: NotificationService, useValue: notificationService },
        { provide: TeacherProjectService, useValue: projectService }
      ]
    }).compileComponents();
  });

  afterEach(() => fixture?.destroy());

  for (const componentType of ['MultipleChoice', 'OpenResponse']) {
    it(`locks other tabs for invalid ${componentType} JSON`, () => {
      const jsonEditor = createEditor(componentType);
      jsonEditor['updateJSON']('{"type":');
      fixture.detectChanges();

      const tabLabels = getTabLabels();
      expect(tabLabels.map((label) => label.getAttribute('aria-disabled'))).toEqual([
        'true',
        'true',
        'false'
      ]);
      expect(tabLabels.map((label) => label.getAttribute('title'))).toEqual([
        'Fix JSON errors before changing other settings',
        'Fix JSON errors before changing other settings',
        null
      ]);
      expect(getComputedStyle(tabLabels[0]).pointerEvents).toBe('auto');
      tabLabels[0].click();
      fixture.detectChanges();
      expect(tabLabels[2].getAttribute('aria-selected')).toBe('true');

      jsonEditor['updateJSON'](`{"id":"component1","type":"${componentType}"}`);
      fixture.detectChanges();
      expect(tabLabels.map((label) => label.getAttribute('aria-disabled'))).toEqual([
        'false',
        'false',
        'false'
      ]);
      expect(tabLabels.map((label) => label.getAttribute('title'))).toEqual([null, null, null]);
    });

    it(`saves valid ${componentType} JSON after one second`, fakeAsync(() => {
      const jsonEditor = createEditor(componentType);
      jsonEditor['updateJSON'](`{"id":"component1","type":"${componentType}"}`);
      tick(999);
      expect(projectService.saveProject).not.toHaveBeenCalled();
      tick(1);

      expect(replaceComponent).toHaveBeenCalledWith('component1', {
        id: 'component1',
        type: componentType
      });
      expect(projectService.saveProject).toHaveBeenCalledTimes(1);
    }));
  }

  it('does not save when invalid text replaces a valid debounced edit', fakeAsync(() => {
    const jsonEditor = createEditor();
    jsonEditor['updateJSON']('{"type":"MultipleChoice","prompt":"updated"}');
    tick(500);
    jsonEditor['updateJSON']('{"type":');
    tick(1000);

    expect(projectService.saveProject).not.toHaveBeenCalled();
    expect(replaceComponent).not.toHaveBeenCalled();
  }));

  it('disables undo when saved JSON matches current JSON', () => {
    const jsonEditor = createEditor();
    const undoButton = fixture.nativeElement.querySelector('button');
    const savedText = jsonEditor['savedComponentContentJSONString'];

    expect(undoButton.disabled).toBeTrue();

    jsonEditor['updateJSON']('{');
    fixture.detectChanges();
    expect(undoButton.disabled).toBeFalse();

    jsonEditor['updateJSON'](savedText);
    fixture.detectChanges();
    expect(undoButton.disabled).toBeTrue();
  });

  it('undo reverts to last saved JSON', fakeAsync(() => {
    const jsonEditor = createEditor();
    const savedText = jsonEditor['savedComponentContentJSONString'];
    jsonEditor['updateJSON']('{');
    jsonEditor['undoChanges']();
    fixture.detectChanges();

    expect(jsonEditor['componentContentJSONString']).toBe(savedText);
  }));

  it('advances the undo snapshot only after a successful save', fakeAsync(() => {
    let resolveSave: (response: { status: string }) => void;
    projectService.saveProject.and.returnValue(new Promise((resolve) => (resolveSave = resolve)));
    const jsonEditor = createEditor();
    const editedText = '{"type":"MultipleChoice","prompt":"saved"}';
    jsonEditor['updateJSON'](editedText);
    tick(1000);
    resolveSave({ status: 'success' });
    flushMicrotasks();

    expect(jsonEditor['savedComponentContentJSONString']).toBe(editedText);

    jsonEditor['updateJSON']('{');
    jsonEditor['undoChanges']();
    fixture.detectChanges();

    expect(jsonEditor['componentContentJSONString']).toBe(editedText);
  }));

  it('does not advance the undo snapshot after a failed save', fakeAsync(() => {
    projectService.saveProject.and.returnValue(Promise.resolve({ status: 'error' }));
    const jsonEditor = createEditor();
    const initialText = jsonEditor['savedComponentContentJSONString'];
    jsonEditor['updateJSON']('{"type":"MultipleChoice","prompt":"failed"}');
    tick(1000);
    flushMicrotasks();

    expect(jsonEditor['savedComponentContentJSONString']).toBe(initialText);

    jsonEditor['updateJSON']('{');
    jsonEditor['undoChanges']();

    expect(jsonEditor['componentContentJSONString']).toBe(initialText);
    expect(projectService.saveProject).toHaveBeenCalledTimes(1);
  }));

  it('warns before reloading or closing the tab when the current editor text is invalid', () => {
    const jsonEditor = createEditor();
    const textarea = fixture.nativeElement.querySelector('textarea');
    textarea.value = '{"type":';
    const event = new Event('beforeunload', { cancelable: true }) as BeforeUnloadEvent;

    jsonEditor['beforeUnload'](event);

    expect(event.defaultPrevented).toBeTrue();
  });

  it('does not warn before reloading or closing the tab when the current editor text is valid', () => {
    const jsonEditor = createEditor();
    const textarea = fixture.nativeElement.querySelector('textarea');
    textarea.value = '{"type":"MultipleChoice"}';
    const event = new Event('beforeunload', { cancelable: true }) as BeforeUnloadEvent;

    jsonEditor['beforeUnload'](event);

    expect(event.defaultPrevented).toBeFalse();
  });

  function createEditor(componentType = 'MultipleChoice'): EditComponentJsonComponent {
    fixture = TestBed.createComponent(TestHostComponent);
    fixture.componentInstance.component = new WISEComponent(
      { id: 'component1', type: componentType },
      'node1'
    );
    fixture.detectChanges();
    return fixture.debugElement.query(By.directive(EditComponentJsonComponent))
      .componentInstance as EditComponentJsonComponent;
  }

  function getTabLabels(): HTMLElement[] {
    const nativeElement = fixture.nativeElement as HTMLElement;
    return Array.from(nativeElement.querySelectorAll<HTMLElement>('[role="tab"]'));
  }
});
