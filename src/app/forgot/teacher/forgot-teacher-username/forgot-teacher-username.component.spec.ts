import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ForgotTeacherUsernameComponent } from './forgot-teacher-username.component';
import { TeacherService } from '../../../teacher/teacher.service';
import { Observable } from 'rxjs';
import { provideRouter, Router } from '@angular/router';

export class MockTeacherService {
  sendForgotUsernameEmail(email: string): Observable<any> {
    return new Observable((observer) => {
      observer.next({
        status: 'success',
        messageCode: 'emailSent'
      });
      observer.complete();
    });
  }
}

describe('ForgotTeacherUsernameComponent', () => {
  let component: ForgotTeacherUsernameComponent;
  let fixture: ComponentFixture<ForgotTeacherUsernameComponent>;

  const submitAndReceiveResponse = (teacherServiceFunctionName, status, messageCode) => {
    const teacherService = TestBed.inject(TeacherService);
    const observableResponse = createObservableResponse(status, messageCode);
    vi.spyOn(teacherService, teacherServiceFunctionName).mockReturnValue(observableResponse);
    component.submit();
    fixture.detectChanges();
  };

  const createObservableResponse = (status, messageCode) => {
    const observableResponse = new Observable((observer) => {
      const response = {
        status: status,
        messageCode: messageCode
      };
      observer.next(response);
      observer.complete();
    });
    return observableResponse;
  };

  const getErrorMessage = () => {
    const errorMessage = fixture.debugElement.nativeElement.querySelector('.warn');
    return errorMessage.textContent;
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ForgotTeacherUsernameComponent],
      providers: [{ provide: TeacherService, useClass: MockTeacherService }, provideRouter([])]
    });
    fixture = TestBed.createComponent(ForgotTeacherUsernameComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should show a failed to send email message', () => {
    submitAndReceiveResponse('sendForgotUsernameEmail', 'failure', 'failedToSendEmail');
    expect(getErrorMessage()).toContain('The server has encountered an error');
  });

  it('should show an email not found message', () => {
    submitAndReceiveResponse('sendForgotUsernameEmail', 'failure', 'emailNotFound');
    expect(getErrorMessage()).toContain(
      'We did not find a WISE account associated with that email'
    );
  });

  it('should navigate to the success page', () => {
    const teacherService = TestBed.inject(TeacherService);
    const observableResponse = Observable.create((observer) => {
      const response = {
        status: 'success',
        messageCode: 'emailSent'
      };
      observer.next(response);
      observer.complete();
    });
    vi.spyOn(teacherService, 'sendForgotUsernameEmail').mockReturnValue(observableResponse);
    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigate');
    component.setControlFieldValue('email', 'spongebob@bikinibottom.com');
    component.submit();
    fixture.detectChanges();
    expect(navigateSpy).toHaveBeenCalledWith(['/forgot/teacher/username/complete']);
  });
});
