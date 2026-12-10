import { ComponentFixture, fakeAsync, TestBed, tick } from '@angular/core/testing';
import { Component as AngularComponent } from '@angular/core';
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
    it(`locks tabs for invalid ${componentType} JSON and saves valid JSON after one second`, fakeAsync(() => {
      fixture = TestBed.createComponent(TestHostComponent);
      fixture.componentInstance.component = new WISEComponent(
        { id: 'component1', type: componentType },
        'node1'
      );
      fixture.detectChanges();

      const jsonEditor = fixture.debugElement.query(By.directive(EditComponentJsonComponent))
        .componentInstance as EditComponentJsonComponent;
      jsonEditor['updateJSON']('{"type":');
      fixture.detectChanges();

      const tabLabels: HTMLElement[] = Array.from(
        fixture.nativeElement.querySelectorAll('[role="tab"]')
      );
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
    fixture = TestBed.createComponent(TestHostComponent);
    fixture.componentInstance.component = new WISEComponent(
      { id: 'component1', type: 'MultipleChoice' },
      'node1'
    );
    fixture.detectChanges();

    const jsonEditor = fixture.debugElement.query(By.directive(EditComponentJsonComponent))
      .componentInstance as EditComponentJsonComponent;
    jsonEditor['updateJSON']('{"type":"MultipleChoice","prompt":"updated"}');
    tick(500);
    jsonEditor['updateJSON']('{"type":');
    tick(1000);

    expect(projectService.saveProject).not.toHaveBeenCalled();
    expect(replaceComponent).not.toHaveBeenCalled();
  }));

  it('warns before reloading or closing the tab when the current editor text is invalid', () => {
    fixture = TestBed.createComponent(TestHostComponent);
    fixture.componentInstance.component = new WISEComponent(
      { id: 'component1', type: 'MultipleChoice' },
      'node1'
    );
    fixture.detectChanges();

    const jsonEditor = fixture.debugElement.query(By.directive(EditComponentJsonComponent))
      .componentInstance as EditComponentJsonComponent;
    const textarea = fixture.nativeElement.querySelector('textarea');
    textarea.value = '{"type":';
    const event = new Event('beforeunload', { cancelable: true }) as BeforeUnloadEvent;

    jsonEditor['beforeUnload'](event);

    expect(event.defaultPrevented).toBeTrue();
  });

  it('does not warn before reloading or closing the tab when the current editor text is valid', () => {
    fixture = TestBed.createComponent(TestHostComponent);
    fixture.componentInstance.component = new WISEComponent(
      { id: 'component1', type: 'MultipleChoice' },
      'node1'
    );
    fixture.detectChanges();

    const jsonEditor = fixture.debugElement.query(By.directive(EditComponentJsonComponent))
      .componentInstance as EditComponentJsonComponent;
    const event = new Event('beforeunload', { cancelable: true }) as BeforeUnloadEvent;

    jsonEditor['beforeUnload'](event);

    expect(event.defaultPrevented).toBeFalse();
  });
});
