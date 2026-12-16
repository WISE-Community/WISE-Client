import { provideHttpClient, withInterceptorsFromDi } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ProjectLocale } from '../../../../../app/domain/projectLocale';
import { ProjectAssetService } from '../../../../../app/services/projectAssetService';
import { StudentTeacherCommonServicesModule } from '../../../../../app/student-teacher-common-services.module';
import { TeacherNodeService } from '../../../services/teacherNodeService';
import { TeacherProjectService } from '../../../services/teacherProjectService';
import { TeacherProjectTranslationService } from '../../../services/teacherProjectTranslationService';
import { ShowGroupWorkAuthoringComponent } from './show-group-work-authoring.component';
import { PeerGroupingAuthoringService } from '../../../services/peerGroupingAuthoringService';

describe('ShowGroupWorkAuthoringComponent', () => {
  let component: ShowGroupWorkAuthoringComponent;
  let fixture: ComponentFixture<ShowGroupWorkAuthoringComponent>;
  const nodeId1 = 'node1';

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ShowGroupWorkAuthoringComponent, StudentTeacherCommonServicesModule],
      providers: [
        PeerGroupingAuthoringService,
        ProjectAssetService,
        TeacherNodeService,
        TeacherProjectService,
        TeacherProjectTranslationService,
        provideHttpClient(withInterceptorsFromDi())
      ]
    }).compileComponents();
  });

  beforeEach(() => {
    const projectService = TestBed.inject(TeacherProjectService);
    vi.spyOn(projectService, 'getLocale').mockReturnValue(new ProjectLocale({ default: 'en-US' }));
    fixture = TestBed.createComponent(ShowGroupWorkAuthoringComponent);
    vi.spyOn(projectService, 'isDefaultLocale').mockReturnValue(true);
    vi.spyOn(projectService, 'getFlattenedProjectAsNodeIds').mockReturnValue([nodeId1]);
    vi.spyOn(projectService, 'getPeerGroupings').mockReturnValue([]);
    component = fixture.componentInstance;
    component.componentContent = {};
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
