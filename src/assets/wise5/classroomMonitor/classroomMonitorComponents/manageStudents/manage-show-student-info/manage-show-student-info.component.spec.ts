import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA } from '@angular/material/dialog';
import { ConfigService } from '../../../../services/configService';
import { ManageShowStudentInfoComponent } from './manage-show-student-info.component';
import { provideHttpClient } from '@angular/common/http';

class ConfigServiceStub {
  getPermissions() {}
}

let configService: ConfigService;
let fixture: ComponentFixture<ManageShowStudentInfoComponent>;
let http: HttpTestingController;
let component: ManageShowStudentInfoComponent;
const user: any = {};

describe('ManageShowStudentInfoComponent', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ManageShowStudentInfoComponent],
      providers: [
        { provide: ConfigService, useClass: ConfigServiceStub },
        { provide: MAT_DIALOG_DATA, useValue: user },
        provideHttpClient(),
        provideHttpClientTesting()
      ]
    });
    configService = TestBed.inject(ConfigService);
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ManageShowStudentInfoComponent);
    component = fixture.componentInstance;
  });
  usernameVisible();
});

function usernameVisible() {
  describe('username', () => {
    it('should appear when user has ViewStudentNames permission', () => {
      spyOnCanViewStudentNames(true);
      fixture.detectChanges();
      expect(getUsernameDisplays().length).toEqual(2);
    });
    it('should not appear when user does not have ViewStudentNames permission', () => {
      spyOnCanViewStudentNames(false);
      fixture.detectChanges();
      expect(getUsernameDisplays().length).toEqual(0);
    });
  });
}

function spyOnCanViewStudentNames(canView: boolean) {
  vi.spyOn(configService, 'getPermissions').mockReturnValue({
    canGradeStudentWork: true,
    canViewStudentNames: canView,
    canAuthorProject: true
  });
}

function getUsernameDisplays() {
  return fixture.debugElement.nativeElement.querySelectorAll('.username');
}
