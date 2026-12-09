import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { MatTab } from '@angular/material/tabs';
import { MockComponents, MockProvider } from 'ng-mocks';
import { ConfigService } from '../../services/configService';
import { NotificationService } from '../../services/notificationService';
import { TeacherProjectService } from '../../services/teacherProjectService';
import { UserService } from '../../../../app/services/user.service';
import { EditUnitTypeComponent } from '../edit-unit-type/edit-unit-type.component';
import { MilestonesAuthoringComponent } from '../milestones-authoring/milestones-authoring.component';
import { RubricAuthoringComponent } from '../rubric/rubric-authoring.component';
import { AdvancedProjectAuthoringComponent } from './advanced-project-authoring.component';

describe('AdvancedProjectAuthoringComponent', () => {
  let component: AdvancedProjectAuthoringComponent;
  let fixture: ComponentFixture<AdvancedProjectAuthoringComponent>;
  let projectService: TeacherProjectService;
  let jsonValidityMessages: boolean[];

  beforeEach(async () => {
    jsonValidityMessages = [];
    await TestBed.configureTestingModule({
      imports: [
        AdvancedProjectAuthoringComponent,
        MockComponents(
          EditUnitTypeComponent,
          MilestonesAuthoringComponent,
          RubricAuthoringComponent
        )
      ],
      providers: [
        MockProvider(ConfigService, {
          getContextPath: () => '',
          getProjectId: () => '1'
        }),
        MockProvider(NotificationService, {
          setIsJSONValidMessage: (isJSONValid: boolean) => {
            jsonValidityMessages.push(isJSONValid);
          }
        }),
        MockProvider(TeacherProjectService),
        MockProvider(UserService, { getUserId: () => 1 })
      ]
    }).compileComponents();

    projectService = TestBed.inject(TeacherProjectService);
    projectService.project = { theme: 'default' };
    spyOn(projectService, 'getProjectMetadata').and.returnValue({
      authors: [],
      unitType: 'Platform'
    });

    fixture = TestBed.createComponent(AdvancedProjectAuthoringComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should disable other tabs immediately while the JSON is invalid', () => {
    const textarea = fixture.debugElement.query(By.css('textarea')).nativeElement;
    textarea.value = '{"title":';
    textarea.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    const tabs = fixture.debugElement
      .queryAll(By.directive(MatTab))
      .map((tab) => tab.injector.get(MatTab));
    expect(tabs.length).toBe(4);
    expect(tabs.slice(0, 3).every((tab) => tab.disabled)).toBeTrue();
    expect(tabs[3].disabled).toBeFalse();
    expect(jsonValidityMessages).toEqual([true, false]);

    textarea.value = '{"title":"valid"}';
    textarea.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(tabs.slice(0, 3).every((tab) => !tab.disabled)).toBeTrue();
    expect(jsonValidityMessages).toEqual([true, false, true]);
  });

  it('should not save invalid JSON', () => {
    component['projectJSONStringChanged']('{"title":');
    component['saveProjectJSONString']();

    expect(projectService.setProject).not.toHaveBeenCalled();
    expect(projectService.checkPotentialStartNodeIdChangeThenSaveProject).not.toHaveBeenCalled();
    expect(TestBed.inject(NotificationService).showJSONInvalidMessage).toHaveBeenCalled();
  });

  it('should disable other tabs when a project parsing error marks JSON invalid', () => {
    spyOn(projectService, 'setProject').and.throwError('Invalid project structure');
    component['projectJSONStringChanged']('{"nodes":[]}');

    component['saveProjectJSONString']();
    fixture.detectChanges();

    const tabs = fixture.debugElement
      .queryAll(By.directive(MatTab))
      .map((tab) => tab.injector.get(MatTab));
    expect(tabs.slice(0, 3).every((tab) => tab.disabled)).toBeTrue();
    expect(tabs[3].disabled).toBeFalse();
    expect(TestBed.inject(NotificationService).showJSONInvalidMessage).toHaveBeenCalled();
    expect(projectService.checkPotentialStartNodeIdChangeThenSaveProject).not.toHaveBeenCalled();

    component['projectJSONStringChanged']('{"nodes":[{}]}');
    fixture.detectChanges();
    expect(tabs.slice(0, 3).every((tab) => !tab.disabled)).toBeTrue();
    expect(jsonValidityMessages[jsonValidityMessages.length - 1]).toBeTrue();
  });

  it('should save valid JSON', () => {
    component['projectJSONStringChanged']('{"title":"valid"}');
    component['saveProjectJSONString']();

    expect(projectService.setProject).toHaveBeenCalledWith({ title: 'valid' });
    expect(projectService.checkPotentialStartNodeIdChangeThenSaveProject).toHaveBeenCalled();
    expect(TestBed.inject(NotificationService).showJSONValidMessage).toHaveBeenCalled();
  });
});
