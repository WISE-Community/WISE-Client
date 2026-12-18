import { ComponentFixture, TestBed, fakeAsync, tick, waitForAsync } from '@angular/core/testing';
import { LoginHomeComponent } from './login-home.component';
import { UserService } from '../../services/user.service';
import { of } from 'rxjs';
import { ConfigService } from '../../services/config.service';
import { RECAPTCHA_V3_SITE_KEY, ReCaptchaV3Service } from 'ng-recaptcha-2';
import { By } from '@angular/platform-browser';
import { HttpClient, provideHttpClient } from '@angular/common/http';
import { provideRouter, Router } from '@angular/router';
import { Location } from '@angular/common';
import { getErrorMessage } from '../../common/test-helper';

let component: LoginHomeComponent;
let configService: ConfigService;
const contextPath: string = '/wise';
let fixture: ComponentFixture<LoginHomeComponent>;
let http: HttpClient;
const recaptchaPrivateKey: string = 'the-private-key';
let recaptchaV3Service: ReCaptchaV3Service;
const redirectUrl: string = `${contextPath}/api/j_acegi_security_check`;
let router: Router;
let userService: UserService;

describe('LoginHomeComponent!', () => {
  beforeEach(waitForAsync(() => {
    TestBed.configureTestingModule({
      imports: [LoginHomeComponent],
      providers: [
        ConfigService,
        { provide: RECAPTCHA_V3_SITE_KEY, useValue: recaptchaPrivateKey },
        ReCaptchaV3Service,
        UserService,
        provideHttpClient(),
        provideRouter([])
      ]
    }).compileComponents();
  }));

  beforeEach(() => {
    configService = TestBed.inject(ConfigService);
    http = TestBed.inject(HttpClient);
    recaptchaV3Service = TestBed.inject(ReCaptchaV3Service);
    router = TestBed.inject(Router);
    userService = TestBed.inject(UserService);
    spyOn(userService, 'getRedirectUrl').and.returnValue(redirectUrl);
    spyOn(configService, 'getRecaptchaPublicKey').and.returnValue('the-public-key');
    spyOn(configService, 'getContextPath').and.returnValue(contextPath);
    fixture = TestBed.createComponent(LoginHomeComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  getRedirectUrl();
  login();
});

function getRedirectUrl() {
  describe('getRedirectUrl()', () => {
    it('should add redirectUrl to Google login url', () => {
      expect(component.getRedirectUrl('google')).toEqual(
        `/oauth2/authorization/google?redirectUrl=/wise/api/j_acegi_security_check`
      );
    });

    it('should keep the locale base href in the Google login redirectUrl', () => {
      spyOn(TestBed.inject(Location), 'prepareExternalUrl').and.callFake((url) => `/es${url}`);
      expect(component.getRedirectUrl('google')).toEqual(
        `/oauth2/authorization/google?redirectUrl=/es/wise/api/j_acegi_security_check`
      );
    });
  });
}

function login() {
  describe('login()', () => {
    loginWithRecaptchaDisabled();
    loginWithRecaptchaEnabled();
  });
}

function loginWithRecaptchaDisabled() {
  describe('recaptcha is disabled', () => {
    beforeEach(() => {
      component.isRecaptchaEnabled = false;
    });
    incorrectPassword();
    correctPassword();
    loginDisabled();
  });
}

function loginDisabled() {
  describe('sign-in is disabled on the site', () => {
    it('should show the sign-in disabled message instead of the password error', fakeAsync(() => {
      spyOn(http, 'post').and.returnValue(of('{"status":"error","isLoginDisabled":true}'));
      spyOn(http, 'get').and.returnValue(of(null));
      component.login();
      tickAndDetectChanges();
      const messages = fixture.debugElement
        .queryAll(By.css('p.warn'))
        .map((element) => element.nativeElement.textContent.trim());
      expect(messages).toEqual(['Signing in is disabled right now. Please try again later.']);
    }));

    it('should show the sign-in disabled message when opened with loginDisabled', fakeAsync(() => {
      router.navigateByUrl('/?loginDisabled=true');
      tickAndDetectChanges();
      const messages = fixture.debugElement
        .queryAll(By.css('p.warn'))
        .map((element) => element.nativeElement.textContent.trim());
      expect(messages).toEqual(['Signing in is disabled right now. Please try again later.']);
    }));
  });
}

function incorrectPassword() {
  describe('user enters incorrect password', () => {
    it('should show error message', fakeAsync(() => {
      spyOn(http, 'post').and.returnValue(of({}));
      spyOn(http, 'get').and.returnValue(of(null));
      component.login();
      tickAndDetectChanges();
      const errorMessageElement = fixture.debugElement
        .queryAll(By.css('p'))
        .find(
          (element) =>
            element.nativeElement.textContent.trim() ===
            'Username and password not recognized. Please try again.'
        );
      expect(errorMessageElement.nativeElement.classList.contains('warn')).toBeTruthy();
      expect(component.credentials.password).toEqual('');
    }));
  });
}

function correctPassword() {
  describe('user enters correct password', () => {
    it('should navigate to home page', fakeAsync(() => {
      spyOn(http, 'post').and.returnValue(of({}));
      spyOn(http, 'get').and.returnValue(of({ id: 1 }));
      const routerNavigateSpy = spyOn(router, 'navigateByUrl');
      component.login();
      tickAndDetectChanges();
      expect(routerNavigateSpy).toHaveBeenCalledWith(redirectUrl);
    }));
  });
}

function loginWithRecaptchaEnabled() {
  xdescribe('recaptcha is enabled', () => {
    beforeEach(() => {
      component.isRecaptchaEnabled = true;
      spyOn(recaptchaV3Service, 'execute').and.returnValue(of('token'));
    });

    describe('recaptcha verification fails', () => {
      it('should show the recaptcha error message', fakeAsync(() => {
        spyOn(http, 'post').and.returnValue(of({ isRecaptchaVerificationFailed: true }));
        spyOn(http, 'get').and.returnValue(of(null));
        component.login();
        tickAndDetectChanges();
        expect(getErrorMessage(fixture)).toEqual(
          'Recaptcha failed. Please reload the page and try again!'
        );
      }));
    });
  });
}

function tickAndDetectChanges() {
  tick();
  fixture.detectChanges();
}
