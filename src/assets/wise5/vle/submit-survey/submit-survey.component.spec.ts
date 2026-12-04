import { ComponentFixture, TestBed } from '@angular/core/testing';
import { SubmitSurveyComponent } from './submit-survey.component';
import { ProjectService } from '../../services/projectService';
import { NodeStatusService } from '../../services/nodeStatusService';
import { MockProviders } from 'ng-mocks';
import { HarnessLoader } from '@angular/cdk/testing';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { MatButtonHarness } from '@angular/material/button/testing';
import { provideHttpClient, withInterceptorsFromDi } from '@angular/common/http';
import { SessionService } from '../../services/sessionService';

let fixture: ComponentFixture<SubmitSurveyComponent>;
let loader: HarnessLoader;
let nodeStatusService: NodeStatusService;
let projectService: ProjectService;
describe('SubmitSurveyComponent', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SubmitSurveyComponent],
      providers: [
        MockProviders(NodeStatusService, ProjectService, SessionService),
        provideHttpClient(withInterceptorsFromDi())
      ]
    }).compileComponents();
    projectService = TestBed.inject(ProjectService);
    projectService.idToOrder = {
      node1: '0'
    };
    nodeStatusService = TestBed.inject(NodeStatusService);
    fixture = TestBed.createComponent(SubmitSurveyComponent);
    fixture.detectChanges();
    loader = TestbedHarnessEnvironment.loader(fixture);
  });

  submitSurvey_UnitIncomplete_ShowIncompleteSubmitWarning();
  submitSurvey_UnitComplete_ShowGenericSubmitWarning();
});

function submitSurvey_UnitIncomplete_ShowIncompleteSubmitWarning() {
  describe('Unit is incomplete', () => {
    beforeEach(() => {
      vi.spyOn(projectService, 'isApplicationNode').mockReturnValue(true);
      vi.spyOn(nodeStatusService, 'getNodeStatusByNodeId').mockReturnValue({
        isCompleted: false
      });
      vi.spyOn(projectService, 'getNodePositionById').mockReturnValue('1.1');
    });

    it('submitSurvey() should show incomplete message', async () => {
      vi.spyOn(window, 'confirm');
      await (await loader.getHarness(MatButtonHarness)).click();
      expect(window.confirm).toHaveBeenCalledWith(
        'You have not completed the following steps:  1.1\n\nAre you sure you want to submit your final responses?'
      );
    });
  });
}

function submitSurvey_UnitComplete_ShowGenericSubmitWarning() {
  describe('Unit is complete', () => {
    beforeEach(() => {
      vi.spyOn(projectService, 'isApplicationNode').mockReturnValue(true);
      vi.spyOn(nodeStatusService, 'getNodeStatusByNodeId').mockReturnValue({
        isCompleted: true
      });
    });

    it('submitSurvey() should show generic message', async () => {
      vi.spyOn(window, 'confirm');
      await (await loader.getHarness(MatButtonHarness)).click();
      expect(window.confirm).toHaveBeenCalledWith(
        'Are you sure you want to submit your final responses?'
      );
    });
  });
}
