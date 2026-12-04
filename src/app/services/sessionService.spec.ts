import type { Mock } from 'vitest';
import { TestBed, tick, fakeAsync, discardPeriodicTasks } from '@angular/core/testing';
import { SessionService } from '../../assets/wise5/services/sessionService';
import { ConfigService } from '../../assets/wise5/services/configService';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { of, throwError } from 'rxjs';
import { HttpClient, provideHttpClient, withInterceptorsFromDi } from '@angular/common/http';
let service: SessionService;
let configService: ConfigService;

describe('SessionService', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [],
      providers: [
        ConfigService,
        SessionService,
        provideHttpClient(withInterceptorsFromDi()),
        provideHttpClientTesting()
      ]
    });
    configService = TestBed.inject(ConfigService);
    service = TestBed.inject(SessionService);
  });

  calculateIntervals();
  initializeSession();
  userIsActive();
  checkMouseevent();
  checkForLogout();
  renewSession();
  serverAnswers();
  leaveClosedSite();
});

function calculateIntervals() {
  describe('calculateIntervals()', () => {
    it('should calculate the warn and logout intervals when session timeout is 10 minutes', () => {
      const sessionTimeout = 600;
      const intervals = service.calculateIntervals(sessionTimeout);
      expect(intervals.showWarningInterval).toEqual(540);
      expect(intervals.forceLogoutAfterWarningInterval).toEqual(60);
    });

    it('should calculate the warn and logout intervals when session timeout is 30 minutes', () => {
      const sessionTimeout = 1800;
      const intervals = service.calculateIntervals(sessionTimeout);
      expect(intervals.showWarningInterval).toEqual(1620);
      expect(intervals.forceLogoutAfterWarningInterval).toEqual(180);
    });

    it('should calculate the warn and logout intervals when session timeout is 60 minutes', () => {
      const sessionTimeout = 3600;
      const intervals = service.calculateIntervals(sessionTimeout);
      expect(intervals.showWarningInterval).toEqual(3300);
      expect(intervals.forceLogoutAfterWarningInterval).toEqual(300);
    });
  });
}

function initializeSession() {
  describe('initializeSession()', () => {
    it('should start check mouse event when the session has a timeout', () => {
      vi.spyOn(configService, 'getConfigParam').mockReturnValue(1800);
      const startCheckMouseEventSpy = vi.spyOn(service, 'startCheckMouseEvent');
      service.initializeSession();
      expect(startCheckMouseEventSpy).toHaveBeenCalled();
    });

    it('does not start the check timer when the session never expires', () => {
      vi.spyOn(configService, 'getConfigParam').mockReturnValue(-1);
      const startCheckMouseEventSpy = vi.spyOn(service, 'startCheckMouseEvent');
      service.initializeSession();
      expect(startCheckMouseEventSpy).not.toHaveBeenCalled();
    });

    it('keeps a single check timer when called more than once', fakeAsync(() => {
      vi.spyOn(configService, 'getConfigParam').mockReturnValue(1800);
      const checkMouseEventSpy = vi.spyOn(service, 'checkMouseEvent');
      service.initializeSession();
      service.initializeSession();
      tick(60000);
      expect(checkMouseEventSpy).toHaveBeenCalledTimes(1);
      discardPeriodicTasks();
    }));

    it('clears a warning left over from an earlier session', () => {
      vi.spyOn(configService, 'getConfigParam').mockReturnValue(1800);
      vi.spyOn(service, 'startCheckMouseEvent');
      service.showWarning();
      service.initializeSession();
      expect(service.isShowingWarning()).toBe(false);
    });
  });

  describe('stopCheckMouseEvent()', () => {
    it('stops the check timer', fakeAsync(() => {
      vi.spyOn(configService, 'getConfigParam').mockReturnValue(1800);
      const checkMouseEventSpy = vi.spyOn(service, 'checkMouseEvent');
      service.initializeSession();
      service.stopCheckMouseEvent();
      tick(120000);
      expect(checkMouseEventSpy).not.toHaveBeenCalled();
    }));
  });
}

function userIsActive() {
  describe('userIsActive()', () => {
    it('should set last activity timestamp when the user interacts', () => {
      service.userIsActive();
      const renewSessionSpy = vi.spyOn(service, 'renewSession');
      service.checkMouseEvent();
      expect(renewSessionSpy).toHaveBeenCalled();
    });
  });
}

function checkMouseevent() {
  describe('checkMouseEvent()', () => {
    it('should renew session if user has been active within last minute', () => {
      vi.spyOn(service, 'isActiveWithinLastMinute').mockReturnValue(true);
      const renewSessionSpy = vi.spyOn(service, 'renewSession');
      service.checkMouseEvent();
      expect(renewSessionSpy).toHaveBeenCalled();
    });

    it('should check for logout if user has not been active within last minute', () => {
      vi.spyOn(service, 'isActiveWithinLastMinute').mockReturnValue(false);
      const checkForLogoutSpy = vi.spyOn(service, 'checkForLogout');
      service.checkMouseEvent();
      expect(checkForLogoutSpy).toHaveBeenCalled();
    });
  });
}

function checkForLogout() {
  describe('checkForLogout()', () => {
    it('should force logout when user is inactive for long enough', () => {
      vi.spyOn(service, 'isInactiveLongEnoughToForceLogout').mockReturnValue(true);
      vi.spyOn(service, 'checkSession').mockReturnValue(of('ended'));
      const forceLogOutSpy = vi.spyOn(service, 'forceLogOut');
      service.checkForLogout();
      expect(forceLogOutSpy).toHaveBeenCalled();
    });

    it('should not force logout when user is inactive for long enough but session is active', () => {
      vi.spyOn(service, 'isInactiveLongEnoughToForceLogout').mockReturnValue(true);
      vi.spyOn(service, 'checkSession').mockReturnValue(of('active'));
      const forceLogOutSpy = vi.spyOn(service, 'forceLogOut');
      service.checkForLogout();
      expect(forceLogOutSpy).not.toHaveBeenCalled();
    });

    it('should show warning when user is inactive for long enough to warn and warning is not showing', () => {
      vi.spyOn(service, 'isInactiveLongEnoughToForceLogout').mockReturnValue(false);
      vi.spyOn(service, 'isInactiveLongEnoughToWarn').mockReturnValue(true);
      vi.spyOn(service, 'isShowingWarning').mockReturnValue(false);
      const showWarningSpy = vi.spyOn(service, 'showWarning');
      service.checkForLogout();
      expect(showWarningSpy).toHaveBeenCalled();
    });
  });
}

function renewSession() {
  describe('renewSession()', () => {
    it('should renew the session', fakeAsync(() => {
      vi.spyOn(service, 'checkSession').mockReturnValue(of('active'));
      const logOutSpy = vi.spyOn(service, 'logOut');
      service.renewSession();
      tick();
      expect(logOutSpy).not.toHaveBeenCalled();
    }));

    it('should log the user out when renew session fails', fakeAsync(() => {
      vi.spyOn(service, 'checkSession').mockReturnValue(of('ended'));
      const logOutSpy = vi.spyOn(service, 'logOut');
      service.renewSession();
      tick();
      expect(logOutSpy).toHaveBeenCalled();
    }));
  });
}

function serverAnswers() {
  describe('the answer to a session renewal', () => {
    let http: HttpTestingController;
    let navigateSpy: Mock;

    beforeEach(() => {
      vi.spyOn(configService, 'getConfigParam').mockReturnValue('/api/session/renew');
      vi.spyOn(configService, 'getSessionLogOutURL').mockReturnValue('/api/logout');
      http = TestBed.inject(HttpTestingController);
      navigateSpy = vi.fn();
      (service as any).navigateTo = navigateSpy;
    });

    it('should sign out when the session has ended', fakeAsync(() => {
      const logOutSpy = vi.spyOn(service, 'logOut');
      service.renewSession();
      http.expectOne('/api/session/renew').flush('false');
      tick();
      expect(logOutSpy).toHaveBeenCalled();
    }));

    it('should sign out to the sign-in page when sign-in has been disabled', fakeAsync(() => {
      service.renewSession();
      http.expectOne('/api/session/renew').flush('requestLogout');
      tick();
      http.expectOne('/api/logout').flush({});
      expect(navigateSpy).toHaveBeenCalledWith('/login?loginDisabled=true');
    }));

    it('should keep the user signed in when the answer is empty', fakeAsync(() => {
      const logOutSpy = vi.spyOn(service, 'logOut');
      service.renewSession();
      http.expectOne('/api/session/renew').flush('');
      tick();
      expect(logOutSpy).not.toHaveBeenCalled();
      http.verify();
    }));
  });
}

function leaveClosedSite() {
  describe('when sign-in has been closed', () => {
    let navigateSpy: Mock<any>;
    let logOutRequest: Mock;

    beforeEach(() => {
      vi.spyOn(service, 'checkSession').mockReturnValue(of('closed'));
      vi.spyOn(configService, 'getSessionLogOutURL').mockReturnValue('/api/logout');
      logOutRequest = vi.spyOn(TestBed.inject(HttpClient), 'get').mockReturnValue(of({}));
      navigateSpy = vi.spyOn<any, 'navigateTo'>(service, 'navigateTo');
    });

    it('should save unsaved work before signing out', fakeAsync(() => {
      let finishSave: () => void;
      service.registerExitSaver(() => new Promise<void>((resolve) => (finishSave = resolve)));
      service.renewSession();
      tick();
      expect(logOutRequest).not.toHaveBeenCalled();
      finishSave();
      tick();
      expect(logOutRequest).toHaveBeenCalledWith('/api/logout');
      expect(navigateSpy).toHaveBeenCalledWith('/login?loginDisabled=true');
    }));

    it('should sign out anyway when a save never answers', fakeAsync(() => {
      service.registerExitSaver(() => new Promise<void>(() => {}));
      service.renewSession();
      tick(9999);
      expect(navigateSpy).not.toHaveBeenCalled();
      tick(1);
      expect(navigateSpy).toHaveBeenCalledWith('/login?loginDisabled=true');
    }));

    it('should not save work whose component has gone', fakeAsync(() => {
      const save = vi.fn().mockReturnValue(Promise.resolve());
      const unregister = service.registerExitSaver(save);
      unregister();
      service.renewSession();
      tick();
      expect(save).not.toHaveBeenCalled();
      expect(navigateSpy).toHaveBeenCalledWith('/login?loginDisabled=true');
    }));

    it('should sign out even when a save throws before it starts', fakeAsync(() => {
      service.registerExitSaver(() => {
        throw new TypeError('no node status');
      });
      service.renewSession();
      tick();
      expect(navigateSpy).toHaveBeenCalledWith('/login?loginDisabled=true');
    }));

    it('should try again at the next renewal when signing out fails', fakeAsync(() => {
      logOutRequest
        .mockReturnValueOnce(throwError(() => new Error('network')))
        .mockReturnValueOnce(of({}));
      service.renewSession();
      tick();
      expect(navigateSpy).not.toHaveBeenCalled();
      service.renewSession();
      tick();
      expect(navigateSpy).toHaveBeenCalledWith('/login?loginDisabled=true');
    }));

    it('should leave an idle session the same way', fakeAsync(() => {
      vi.spyOn(service, 'isInactiveLongEnoughToForceLogout').mockReturnValue(true);
      const forceLogOutSpy = vi.spyOn(service, 'forceLogOut');
      service.checkForLogout();
      tick();
      expect(forceLogOutSpy).not.toHaveBeenCalled();
      expect(navigateSpy).toHaveBeenCalledWith('/login?loginDisabled=true');
    }));
  });
}
