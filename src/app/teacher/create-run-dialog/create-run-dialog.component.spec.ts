import { BehaviorSubject } from 'rxjs/internal/BehaviorSubject';
import { By } from '@angular/platform-browser';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ConfigService } from '../../services/config.service';
import { Course } from '../../domain/course';
import { CreateRunDialogComponent } from './create-run-dialog.component';
import { MatDialogRef, MatDialog } from '@angular/material/dialog';
import { MAT_DIALOG_DATA } from '@angular/material/dialog';
import { Observable } from 'rxjs';
import { of } from 'rxjs';
import { Project } from '../../domain/project';
import { Router } from '@angular/router';
import { Run } from '../../domain/run';
import { TeacherService } from '../teacher.service';
import { User } from '../../domain/user';
import { UserService } from '../../services/user.service';

export class MockTeacherService {
  createRun() {
    return Observable.create((observer) => {
      const run: Run = new Run();
      run.runCode = 'Dog1234';
      run.name = 'Photosynthesis';
      observer.next(run);
      observer.complete();
    });
  }

  setTabIndex() {}

  checkClassroomAuthorization(): Observable<string> {
    return Observable.create('');
  }

  getClassroomCourses(): Observable<Course[]> {
    const courses: Course[] = [];
    const course = new Course({ id: '1', name: 'Test' });
    courses.push(course);
    return new Observable((observer) => {
      observer.next(courses);
      observer.complete();
    });
  }
}

export class MockUserService {
  getUser(): BehaviorSubject<User> {
    const user: User = new User();
    user.username = 'test';
    return Observable.create((observer) => {
      observer.next(user);
      observer.complete();
    });
  }

  isGoogleUser() {
    return false;
  }
}

export class MockConfigService {
  isGoogleClassroomEnabled(): boolean {
    return false;
  }
}

class MockRouter {
  navigate() {}
}

describe('CreateRunDialogComponent', () => {
  let component: CreateRunDialogComponent;
  let fixture: ComponentFixture<CreateRunDialogComponent>;
  const project: Project = new Project();
  project.id = 1;
  project.metadata = {
    title: 'Photosynthesis'
  };
  project.projectThumb = 'photo.png';

  const getSubmitButton = () => {
    return fixture.debugElement.nativeElement.querySelector('button[type="submit"]');
  };

  const getForm = () => {
    return fixture.debugElement.query(By.css('form'));
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [CreateRunDialogComponent],
      providers: [
        { provide: TeacherService, useClass: MockTeacherService },
        { provide: UserService, useClass: MockUserService },
        { provide: ConfigService, useClass: MockConfigService },
        {
          provide: MatDialog,
          useValue: {
            closeAll: () => {}
          }
        },
        {
          provide: MatDialogRef,
          useValue: {
            afterClosed: () =>
              new Observable((observer) => {
                observer.next({});
                observer.complete();
              }),
            close: () => {}
          }
        },
        { provide: MAT_DIALOG_DATA, useValue: { project: project } },
        { provide: Router, useClass: MockRouter }
      ]
    });
    fixture = TestBed.createComponent(CreateRunDialogComponent);
    component = fixture.componentInstance;
    component.project = project;
    component.dialog = TestBed.inject(MatDialog);
    vi.spyOn(component.dialog, 'closeAll');
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should show project info', () => {
    const compiled = fixture.debugElement.nativeElement;
    expect(compiled.textContent).toContain('Photosynthesis');
  });

  it('should get periods string', () => {
    component.periodsGroup.controls[0].get('checkbox').setValue(true);
    component.periodsGroup.controls[2].get('checkbox').setValue(true);
    component.periodsGroup.controls[4].get('checkbox').setValue(true);
    component['customPeriods'].setValue('hello');
    expect(component.getPeriodsString()).toEqual('1,3,5,hello');
  });

  it('should not show period or max workgroup size options if survey is checked', () => {
    let h3ElementsText = Array.from(fixture.nativeElement.querySelectorAll('h3')).map(
      (element: HTMLElement) => element.textContent.trim()
    );
    expect(h3ElementsText.length).toEqual(4);
    expect(h3ElementsText.includes('2. Choose Periods')).toBe(true);
    expect(h3ElementsText.includes('3. Choose Students Per Team')).toBe(true);

    component.form.controls['runType'].setValue('survey');
    fixture.detectChanges();

    h3ElementsText = Array.from(fixture.nativeElement.querySelectorAll('h3')).map(
      (element: HTMLElement) => element.textContent.trim()
    );
    expect(h3ElementsText.length).toEqual(2);
    expect(h3ElementsText.includes('2. Choose Periods')).toBe(false);
    expect(h3ElementsText.includes('3. Choose Students Per Team')).toBe(false);
  });

  it('should disable submit button and invalidate form on initial state (when no period is selected)', () => {
    const submitButton = getSubmitButton();
    expect(component.form.valid).toBeFalsy();
    expect(submitButton.disabled).toBe(true);
  });

  it('should validate form when period is selected or custom period is entered', () => {
    component.periodsGroup.controls[0].get('checkbox').setValue(true);
    fixture.detectChanges();
    expect(component.form.valid).toBeTruthy();
    component.periodsGroup.controls[0].get('checkbox').setValue(false);
    component['customPeriods'].setValue('Section A, Section B');
    fixture.detectChanges();
    expect(component.form.valid).toBeTruthy();
  });

  it('should enable submit button when form is valid', () => {
    const submitButton = getSubmitButton();
    component.periodsGroup.controls[0].get('checkbox').setValue(true);
    fixture.detectChanges();
    expect(submitButton.disabled).toBe(false);
  });

  it('should show the confirmation message when form is successfully submitted', async () => {
    component.periodsGroup.controls[0].get('checkbox').setValue(true);
    const form = getForm();
    form.triggerEventHandler('submit', null);
    fixture.detectChanges();
    const compiled = fixture.debugElement.nativeElement;
    expect(compiled.textContent).toContain('Dog1234');
    expect(compiled.textContent).toContain('Photosynthesis');
  });

  it('should create run with locked after end date false', async () => {
    component.periodsGroup.controls[0].get('checkbox').setValue(true);
    component.form.controls['isLockedAfterEndDate'].setValue(false);
    const startDate = new Date();
    const endDate = new Date(startDate.getTime() + 86400000);
    component.form.controls['startDate'].setValue(startDate);
    component.form.controls['endDate'].setValue(endDate);
    const teacherService = TestBed.inject(TeacherService);
    vi.spyOn(teacherService, 'createRun').mockReturnValue(of({} as Run));
    component.create();
    expect(teacherService.createRun).toHaveBeenCalledWith(
      1,
      '1,',
      false,
      3,
      expect.any(Number),
      expect.any(Number),
      false
    );
  });

  it('should create run with locked after end date true', async () => {
    component.periodsGroup.controls[0].get('checkbox').setValue(true);
    component.form.controls['isLockedAfterEndDate'].setValue(true);
    const startDate = new Date();
    const endDate = new Date(startDate.getTime() + 86400000);
    component.form.controls['startDate'].setValue(startDate);
    component.form.controls['endDate'].setValue(endDate);
    const teacherService = TestBed.inject(TeacherService);
    vi.spyOn(teacherService, 'createRun').mockReturnValue(of({} as Run));
    component.create();
    expect(teacherService.createRun).toHaveBeenCalledWith(
      1,
      '1,',
      false,
      3,
      expect.any(Number),
      expect.any(Number),
      true
    );
  });

  it('should enable locked after end date checkbox', async () => {
    component.form.controls['endDate'].setValue(null);
    component.updateLockedAfterEndDateCheckbox();
    expect(component.form.controls['isLockedAfterEndDate'].value).toEqual(false);
    expect(component.form.controls['isLockedAfterEndDate'].disabled).toEqual(true);
  });

  it('should disable locked after end date checkbox', async () => {
    component.form.controls['endDate'].setValue(new Date());
    component.updateLockedAfterEndDateCheckbox();
    expect(component.form.controls['isLockedAfterEndDate'].value).toEqual(false);
    expect(component.form.controls['isLockedAfterEndDate'].disabled).toEqual(false);
  });
});
