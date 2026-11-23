import { TestBed, tick, fakeAsync } from '@angular/core/testing';
import { SessionService } from '../../assets/wise5/services/sessionService';
import { ConfigService } from '../../assets/wise5/services/configService';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { of } from 'rxjs';
import { provideHttpClient, withInterceptorsFromDi } from '@angular/common/http';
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
    it('should start check mouse event if not in preview mode', () => {
      vi.spyOn(configService, 'isPreview').mockReturnValue(false);
      const startCheckMouseEventSpy = vi.spyOn(service, 'startCheckMouseEvent');
      service.initializeSession();
      expect(startCheckMouseEventSpy).toHaveBeenCalled();
    });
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
      vi.spyOn(service, 'checkIfSessionIsActive').mockReturnValue(of(false));
      const forceLogOutSpy = vi.spyOn(service, 'forceLogOut');
      service.checkForLogout();
      expect(forceLogOutSpy).toHaveBeenCalled();
    });

    it('should not force logout when user is inactive for long enough but session is active', () => {
      vi.spyOn(service, 'isInactiveLongEnoughToForceLogout').mockReturnValue(true);
      vi.spyOn(service, 'checkIfSessionIsActive').mockReturnValue(of(true));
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
      vi.spyOn(service, 'checkIfSessionIsActive').mockReturnValue(of(true));
      const logOutSpy = vi.spyOn(service, 'logOut');
      service.renewSession();
      tick();
      expect(logOutSpy).not.toHaveBeenCalled();
    }));

    it('should log the user out when renew session fails', fakeAsync(() => {
      vi.spyOn(service, 'checkIfSessionIsActive').mockReturnValue(of(false));
      const logOutSpy = vi.spyOn(service, 'logOut');
      service.renewSession();
      tick();
      expect(logOutSpy).toHaveBeenCalled();
    }));
  });
}
