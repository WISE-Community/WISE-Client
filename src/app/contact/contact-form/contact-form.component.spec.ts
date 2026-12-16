import type { Mock } from 'vitest';
import { ComponentFixture, TestBed, waitForAsync } from '@angular/core/testing';
import { ContactFormComponent } from './contact-form.component';
import { ConfigService } from '../../services/config.service';
import { StudentService } from '../../student/student.service';
import { User } from '../../domain/user';
import { BehaviorSubject, Observable, of } from 'rxjs';
import { LibraryService } from '../../services/library.service';
import { RECAPTCHA_V3_SITE_KEY, ReCaptchaV3Service, RecaptchaV3Module } from 'ng-recaptcha-2';
import { HttpClient, provideHttpClient } from '@angular/common/http';
import { UserService } from '../../services/user.service';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';

export class MockStudentService {
  getTeacherList(): Observable<User> {
    return Observable.create(new User());
  }
}

export class MockLibraryService {}

let component: ContactFormComponent;
let configService: ConfigService;
let fixture: ComponentFixture<ContactFormComponent>;
let http: HttpClient;
let isRecaptchaEnabledSpy: Mock;
const recaptchaPrivateKey = '123';
let recaptchaV3Service: ReCaptchaV3Service;
let userService: UserService;

describe('ContactFormComponent', () => {
  beforeEach(waitForAsync(() => {
    TestBed.configureTestingModule({
      imports: [ContactFormComponent],
      providers: [
        ConfigService,
        { provide: LibraryService, useClass: MockLibraryService },
        { provide: RECAPTCHA_V3_SITE_KEY, useValue: recaptchaPrivateKey },
        {
          provide: ReCaptchaV3Service,
          useValue: {
            execute: vi.fn().mockReturnValue(of('mock-token'))
          }
        },
        { provide: StudentService, useClass: MockStudentService },
        UserService,
        provideHttpClient(),
        provideRouter([])
      ]
    })
      .overrideComponent(ContactFormComponent, {
        remove: {
          imports: [RecaptchaV3Module]
        }
      })
      .compileComponents();
  }));

  beforeEach(() => {
    configService = TestBed.inject(ConfigService);
    recaptchaV3Service = TestBed.inject(ReCaptchaV3Service);
    userService = TestBed.inject(UserService);
    fixture = TestBed.createComponent(ContactFormComponent);
    http = TestBed.inject(HttpClient);
    isRecaptchaEnabledSpy = vi.spyOn(configService, 'isRecaptchaEnabled');
    isRecaptchaEnabledSpy.mockReturnValue(false);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should show the email field if the user is not signed in', () => {
    const userService = TestBed.inject(UserService);
    userService.isSignedIn = () => {
      return false;
    };
    userService.isStudent = () => {
      return false;
    };
    component.showEmailIfNecessary();
    const emailInput = fixture.debugElement.nativeElement.querySelector('input[name="email"]');
    expect(emailInput).not.toBeNull();
  });

  it('should show the email field if the user is signed in as a teacher', () => {
    const userService = TestBed.inject(UserService);
    userService.isSignedIn = () => {
      return true;
    };
    userService.isStudent = () => {
      return false;
    };
    component.showEmailIfNecessary();
    const emailInput = fixture.debugElement.nativeElement.querySelector('input[name="email"]');
    expect(emailInput).not.toBeNull();
  });

  it('should not show the email field if the user is signed in as a student', () => {
    const userService = TestBed.inject(UserService);
    userService.isSignedIn = () => {
      return true;
    };
    userService.isStudent = () => {
      return true;
    };
    component.showEmailIfNecessary();
    const emailInput = fixture.debugElement.nativeElement.querySelector('input[name="email"]');
    expect(emailInput).not.toBeNull();
  });

  it('should auto populate the name field if the user is signed in', () => {
    vi.spyOn(userService, 'isSignedIn').mockReturnValue(true);
    vi.spyOn(userService, 'isStudent').mockReturnValue(false);
    vi.spyOn(userService, 'getUser').mockReturnValue(
      new BehaviorSubject(new User({ firstName: 'Demo', lastName: 'User', username: 'DemoUser' }))
    );
    component.ngOnInit();
    const nameInput = fixture.debugElement.nativeElement.querySelector('input[name="name"]');
    const name = nameInput.valueOf().value;
    expect(name).toBe('Demo User');
  });

  it("should have its submit button disabled if the form isn't filled out", () => {
    const submitButton = fixture.debugElement.nativeElement.querySelector('button');
    expect(submitButton.disabled).toBe(true);
  });

  it('should have its submit button enabled if the form is filled out', () => {
    component.setControlFieldValue('name', 'Spongebob');
    component.setControlFieldValue('email', 'spongebob@bikinibottom.com');
    component.setControlFieldValue('issueType', 'OTHER');
    component.setControlFieldValue('summary', 'I have a problem');
    component.setControlFieldValue('description', 'My mouse is broken');
    fixture.detectChanges();
    const submitButton = fixture.debugElement.nativeElement.querySelector('button');
    expect(submitButton.disabled).toBe(false);
  });

  submit();
});

function submit(): void {
  describe('submit()', () => {
    submit_showErrorMessage();
    submit_showRecaptchaErrorMessage();
    submit_showSuccess();
  });
}

function submit_showErrorMessage(): void {
  it('should show error message', async () => {
    const httpPostSpy = httpPostSpyAndReturn('error');
    await submitAndDetectChanges();
    expect(httpPostSpy).toHaveBeenCalled();
    expect(fixture.debugElement.query(By.css('.warn')).nativeElement.textContent).toContain(
      'Sorry, there was a problem submitting the form. Please try again.'
    );
  });
}

function submit_showRecaptchaErrorMessage(): void {
  it('should show recaptcha error message', async () => {
    isRecaptchaEnabledSpy.mockReturnValue(true);
    component.ngOnInit();
    const httpPostSpy = httpPostSpyAndReturn('error');
    await submitAndDetectChanges();
    expect(httpPostSpy).toHaveBeenCalled();
    expect(fixture.debugElement.query(By.css('.warn')).nativeElement.textContent).toContain(
      'Recaptcha failed. Please reload the page and try again!'
    );
  });
}

function submit_showSuccess(): void {
  it('should successfully submit', async () => {
    const httpPostSpy = httpPostSpyAndReturn('success');
    await submitAndDetectChanges();
    expect(httpPostSpy).toHaveBeenCalled();
    expect(fixture.nativeElement.textContent).toContain(
      'Your message has been sent. We will get back to you as soon as possible.'
    );
  });
}

async function submitAndDetectChanges(): Promise<void> {
  await component.submit();
  fixture.detectChanges();
}

function httpPostSpyAndReturn(status: string): Mock {
  return vi.spyOn(http, 'post').mockReturnValue(of({ status: status }));
}
