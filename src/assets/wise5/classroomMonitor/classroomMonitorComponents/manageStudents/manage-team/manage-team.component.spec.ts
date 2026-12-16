import type { Mock } from 'vitest';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog, MatDialogRef } from '@angular/material/dialog';
import { UpdateWorkgroupService } from '../../../../../../app/services/updateWorkgroupService';
import { ConfigService } from '../../../../services/configService';
import { ManageTeamComponent } from './manage-team.component';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { ManageTeamHarness } from './manage-team.harness';
import { of } from 'rxjs';
import { RemoveUserConfirmDialogComponent } from '../remove-user-confirm-dialog/remove-user-confirm-dialog.component';
import { HttpClient, provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';

let component: ManageTeamComponent;
let configService: ConfigService;
let dialog: MatDialog;
let fixture: ComponentFixture<ManageTeamComponent>;
let getPermissionsSpy: Mock;
let http: HttpClient;
let manageTeamHarness: ManageTeamHarness;
const studentName = 'a a';
const studentUsername = 'aa0101';
describe('ManageTeamComponent', () => {
  beforeEach(async () => {
    TestBed.configureTestingModule({
      imports: [ManageTeamComponent],
      providers: [
        ConfigService,
        UpdateWorkgroupService,
        provideHttpClient(),
        provideHttpClientTesting()
      ]
    });
    configService = TestBed.inject(ConfigService);
    dialog = TestBed.inject(MatDialog);
    fixture = TestBed.createComponent(ManageTeamComponent);
    http = TestBed.inject(HttpClient);
    getPermissionsSpy = vi.spyOn(configService, 'getPermissions');
    vi.spyOn(configService, 'getRunId').mockReturnValue(1);
    spyOnCanGradeStudentWork(true);
    component = fixture.componentInstance;
    component.team = {
      workgroupId: 10,
      users: [{ id: 1, name: studentName, username: studentUsername }]
    };
    manageTeamHarness = await TestbedHarnessEnvironment.harnessForFixture(
      fixture,
      ManageTeamHarness
    );
  });
  changePeriodLinkVisibility();
  removeStudent();
});

function spyOnCanGradeStudentWork(canGrade: boolean) {
  getPermissionsSpy.mockReturnValue({
    canGradeStudentWork: canGrade,
    canViewStudentNames: true,
    canAuthorProject: true
  });
}

function changePeriodLinkVisibility() {
  describe('change period link', () => {
    describe('teacher has GradeStudentWork permission', () => {
      it('makes change period link visible', async () => {
        expect(await manageTeamHarness.isChangePeriodLinkVisible()).toBe(true);
      });
    });
    describe('teacher does not have GradeStudentWork permission', () => {
      it('makes change period link not visible', async () => {
        spyOnCanGradeStudentWork(false);
        component.ngOnInit();
        expect(await manageTeamHarness.isChangePeriodLinkVisible()).toBe(false);
      });
    });
    describe('team has no members', () => {
      it('makes change period link not visible', async () => {
        component.team.users = [];
        expect(await manageTeamHarness.isChangePeriodLinkVisible()).toBe(false);
      });
    });
  });
}

function removeStudent() {
  describe('removeStudent()', () => {
    describe('click remove student button on a student', () => {
      it('removes student from the team', async () => {
        vi.spyOn(dialog, 'open').mockReturnValue({
          afterClosed: () => of(true)
        } as MatDialogRef<typeof RemoveUserConfirmDialogComponent>);
        vi.spyOn(http, 'delete').mockReturnValue(of({}));
        await manageTeamHarness.clickRemoveUser(`${studentName} (${studentUsername})`);
        expect(await manageTeamHarness.getMemberCount()).toBe(0);
      });
    });
  });
}
