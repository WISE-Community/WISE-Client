import { provideHttpClient } from '@angular/common/http';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ProjectLocale } from '../../../../../app/domain/projectLocale';
import { ProjectAssetService } from '../../../../../app/services/projectAssetService';
import { StudentTeacherCommonServicesModule } from '../../../../../app/student-teacher-common-services.module';
import { copy } from '../../../common/object/object';
import { ConfigService } from '../../../services/configService';
import { ProjectService } from '../../../services/projectService';
import { TeacherNodeService } from '../../../services/teacherNodeService';
import { TeacherProjectService } from '../../../services/teacherProjectService';
import { TeacherProjectTranslationService } from '../../../services/teacherProjectTranslationService';
import { MockNodeService } from '../../common/MockNodeService';
import { PeerChatAuthoringComponent } from './peer-chat-authoring.component';
import { PeerGroupingAuthoringService } from '../../../services/peerGroupingAuthoringService';

const componentContent = {
  id: 'qn3savv52r',
  type: 'PeerChat',
  prompt: 'You were paired together based on your responses.',
  showSaveButton: false,
  showSubmitButton: false,
  logic: [
    {
      name: 'maximizeSimilarIdeas',
      nodeId: 'node8',
      componentId: 'vau6ihimfk'
    }
  ],
  logicThresholdCount: 0,
  logicThresholdPercent: 0,
  maxMembershipCount: 2,
  showWorkNodeId: 'node8',
  showWorkComponentId: 'vau6ihimfk'
};
describe('PeerChatAuthoringComponent', () => {
  let component: PeerChatAuthoringComponent;
  let fixture: ComponentFixture<PeerChatAuthoringComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PeerChatAuthoringComponent, StudentTeacherCommonServicesModule],
      providers: [
        ConfigService,
        { provide: TeacherNodeService, useClass: MockNodeService },
        PeerGroupingAuthoringService,
        ProjectAssetService,
        ProjectService,
        TeacherProjectService,
        TeacherProjectTranslationService,
        provideHttpClient()
      ],
      schemas: [NO_ERRORS_SCHEMA]
    }).compileComponents();
  });

  beforeEach(() => {
    vi.spyOn(TestBed.inject(TeacherProjectService), 'getLocale').mockReturnValue(
      new ProjectLocale({ default: 'en-US' })
    );
    fixture = TestBed.createComponent(PeerChatAuthoringComponent);
    component = fixture.componentInstance;
    vi.spyOn(TestBed.inject(TeacherProjectService), 'isDefaultLocale').mockReturnValue(true);
    vi.spyOn(TestBed.inject(TeacherProjectService), 'getFlattenedProjectAsNodeIds').mockReturnValue(
      ['node1', 'node2', 'node3']
    );
    vi.spyOn(TestBed.inject(ProjectService), 'getComponent').mockReturnValue(
      copy(componentContent)
    );
    vi.spyOn(TestBed.inject(TeacherProjectService), 'getComponent').mockReturnValue(
      copy(componentContent)
    );
    vi.spyOn(TestBed.inject(TeacherProjectService), 'getPeerGroupings').mockReturnValue([]);
    vi.spyOn(component, 'componentChanged').mockImplementation(() => {});
    component.componentContent = copy(componentContent);
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
