import { TestBed } from '@angular/core/testing';
import { MatDialogModule } from '@angular/material/dialog';
import { StudentTeacherCommonServicesModule } from '../student-teacher-common-services.module';
import { DataService } from './data.service';
import { ProjectService } from '../../assets/wise5/services/projectService';
import { TeacherNodeService } from '../../assets/wise5/services/teacherNodeService';
import { provideHttpClient, withInterceptorsFromDi } from '@angular/common/http';
import { TeacherDataService } from '../../assets/wise5/services/teacherDataService';
import { TeacherProjectService } from '../../assets/wise5/services/teacherProjectService';

let dataService: DataService;
const nodeId1 = 'node1';
const nodeId2 = 'node2';
let projectService: ProjectService;
let service: TeacherNodeService;
describe('TeacherNodeService', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [MatDialogModule, StudentTeacherCommonServicesModule],
      providers: [
        TeacherNodeService,
        TeacherProjectService,
        provideHttpClient(withInterceptorsFromDi())
      ]
    });
    dataService = TestBed.inject(TeacherDataService);
    projectService = TestBed.inject(TeacherProjectService);
    service = TestBed.inject(TeacherNodeService);
  });
  getNextNodeId();
});

function getNextNodeId() {
  describe('getNextNodeId()', () => {
    describe('the next node id is a step node', () => {
      it('gets the next node id in the unit', async () => {
        vi.spyOn(dataService, 'getCurrentNodeId').mockReturnValue(nodeId1);
        vi.spyOn(projectService, 'isApplicationNode').mockReturnValue(true);
        projectService.idToOrder = {};
        projectService.idToOrder[nodeId1] = { order: 1 };
        projectService.idToOrder[nodeId2] = { order: 2 };
        expect(await service.getNextNodeId()).toEqual(nodeId2);
      });
    });
  });
}
