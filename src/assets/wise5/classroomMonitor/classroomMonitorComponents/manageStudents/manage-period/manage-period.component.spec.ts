import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { GetWorkgroupService } from '../../../../../../app/services/getWorkgroupService';
import { WorkgroupService } from '../../../../../../app/services/workgroup.service';
import { ConfigService } from '../../../../services/configService';
import { ManagePeriodComponent } from './manage-period.component';
import classmateUserInfos from '../../../../../../app/services/sampleData/sample_classmateUserInfos.json';
import { provideHttpClient } from '@angular/common/http';

let fixture: ComponentFixture<ManagePeriodComponent>;
let component: ManagePeriodComponent;
let configService: ConfigService;
let workgroupService: WorkgroupService;
const workgroupsInPeriod = new Map<number, any>();
workgroupsInPeriod.set(5, { workgroupId: 5, periodId: 1, users: [{ username: 'student0101' }] });
workgroupsInPeriod.set(7, {
  workgroupId: 7,
  periodId: 1,
  users: [{ username: 'student0103' }, { username: 'student0104' }]
});

describe('ManagePeriodComponent', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ManagePeriodComponent],
      providers: [ConfigService, GetWorkgroupService, WorkgroupService, provideHttpClient()]
    });
    configService = TestBed.inject(ConfigService);
    workgroupService = TestBed.inject(WorkgroupService);
    fixture = TestBed.createComponent(ManagePeriodComponent);
    component = fixture.componentInstance;
    component.period = {
      periodId: 1,
      periodName: '1'
    };
    fixture.detectChanges();
  });
  initTeams();
  initStudents();
});

function initTeams() {
  describe('initTeams', () => {
    it('should initialize teams that are in this period including empty teams', () => {
      vi.spyOn(workgroupService, 'getWorkgroupsInPeriod').mockReturnValue(workgroupsInPeriod);
      vi.spyOn(configService, 'getUsersNotInWorkgroupInPeriod').mockReturnValue([]);
      const allWorkgroupsInPeriodSpy = vi
        .spyOn(TestBed.inject(GetWorkgroupService), 'getAllWorkgroupsInPeriod')
        .mockImplementation((periodId: number) => {
          return of([{ id: 5 }, { id: 7 }, { id: 8 }]);
        });
      component.initTeams();
      expect(component.teams.size).toEqual(2);
      const teamsArray = Array.from(component.teams.values());
      expect(teamsArray[0].workgroupId).toEqual(5);
      expect(teamsArray[1].workgroupId).toEqual(7);
      expect(component.emptyTeams.size).toEqual(1);
      const emptyTeamsArray = Array.from(component.emptyTeams.values());
      expect(emptyTeamsArray[0].workgroupId).toEqual(8);
      expect(allWorkgroupsInPeriodSpy).toHaveBeenCalled();
    });
  });
}

function initStudents() {
  describe('initStudents', () => {
    it('should initialize students that are in this period', () => {
      vi.spyOn(configService, 'getClassmateUserInfos').mockReturnValue(classmateUserInfos);
      component.initStudents();
      expect(component.students.size).toEqual(3);
    });
  });
}
