import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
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

  it('should update the JSON validity message as the text changes', () => {
    const textarea = fixture.debugElement.query(By.css('textarea')).nativeElement;
    textarea.value = '{"title":';
    textarea.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(jsonValidityMessages).toEqual([true, false]);

    textarea.value = '{"title":"valid"}';
    textarea.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(jsonValidityMessages).toEqual([true, false, true]);
  });
});
