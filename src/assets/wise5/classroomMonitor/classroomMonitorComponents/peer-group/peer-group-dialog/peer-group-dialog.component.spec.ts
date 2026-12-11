import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA } from '@angular/material/dialog';
import { WorkgroupService } from '../../../../../../app/services/workgroup.service';
import { TeacherDataService } from '../../../../services/teacherDataService';
import { TeacherProjectService } from '../../../../services/teacherProjectService';
import { TeacherWebSocketService } from '../../../../services/teacherWebSocketService';
import { PeerGroupDialogComponent } from './peer-group-dialog.component';
import { ClassroomStatusService } from '../../../../services/classroomStatusService';
import { PeerGrouping } from '../../../../../../app/domain/peerGrouping';
import { StudentTeacherCommonServicesModule } from '../../../../../../app/student-teacher-common-services.module';
import { provideHttpClient } from '@angular/common/http';
import { MockComponent } from 'ng-mocks';
import { PeerGroupPeriodComponent } from '../peer-group-period/peer-group-period.component';

describe('PeerGroupDialogComponent', () => {
  let component: PeerGroupDialogComponent;
  let fixture: ComponentFixture<PeerGroupDialogComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        PeerGroupDialogComponent,
        StudentTeacherCommonServicesModule,
        MockComponent(PeerGroupPeriodComponent)
      ],
      providers: [
        ClassroomStatusService,
        { provide: MAT_DIALOG_DATA, useValue: {} },
        TeacherDataService,
        TeacherProjectService,
        TeacherWebSocketService,
        WorkgroupService,
        provideHttpClient()
      ]
    }).compileComponents();
  });

  beforeEach(() => {
    fixture = TestBed.createComponent(PeerGroupDialogComponent);
    vi.spyOn(TestBed.inject(TeacherProjectService), 'getStartNodeId').mockReturnValue('node1');
    vi.spyOn(TestBed.inject(TeacherProjectService), 'getRootNode').mockReturnValue({
      id: 'group0'
    });
    vi.spyOn(TestBed.inject(TeacherProjectService), 'getPeerGrouping').mockReturnValue(
      new PeerGrouping()
    );
    vi.spyOn(TestBed.inject(TeacherDataService), 'getCurrentPeriodId').mockReturnValue(1);
    vi.spyOn(TestBed.inject(TeacherDataService), 'getCurrentPeriod').mockReturnValue({
      periodId: 1,
      periodName: '1'
    });
    vi.spyOn(TestBed.inject(TeacherDataService), 'getPeriods').mockReturnValue([
      { periodId: 1, periodName: '1' },
      { id: 2, periodName: '2' }
    ]);
    vi.spyOn(TestBed.inject(WorkgroupService), 'getWorkgroupsInPeriod').mockReturnValue(new Map());
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
