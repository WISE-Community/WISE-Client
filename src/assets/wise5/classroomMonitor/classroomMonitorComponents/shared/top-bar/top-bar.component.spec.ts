import { APP_BASE_HREF } from '@angular/common';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ConfigService } from '../../../../services/configService';
import { NotificationService } from '../../../../services/notificationService';
import { TeacherDataService } from '../../../../services/teacherDataService';
import { ClassroomMonitorTestingModule } from '../../../classroom-monitor-testing.module';
import { TopBarComponent } from './top-bar.component';
import { provideRouter } from '@angular/router';

describe('TopBarComponent', () => {
  let component: TopBarComponent;
  let fixture: ComponentFixture<TopBarComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ClassroomMonitorTestingModule, TopBarComponent],
      providers: [{ provide: APP_BASE_HREF, useValue: '/es/' }, provideRouter([])]
    }).compileComponents();
  });

  beforeEach(() => {
    fixture = TestBed.createComponent(TopBarComponent);
    component = fixture.componentInstance;
    spyOn(TestBed.inject(ConfigService), 'getContextPath').and.returnValue('');
    spyOn(TestBed.inject(ConfigService), 'getMyUserInfo').and.returnValue({});
    spyOn(TestBed.inject(ConfigService), 'getPermissions').and.returnValue({
      canAuthorProject: true,
      canGradeStudentWork: true,
      canViewStudentNames: true
    });
    spyOn(
      TestBed.inject(NotificationService),
      'getLatestActiveNotificationsFromUniqueSource'
    ).and.returnValue([]);
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should keep the locale in the home link', () => {
    const homeLink = fixture.nativeElement.querySelector('.logo-link a');
    expect(homeLink.getAttribute('href')).toEqual('/es/teacher');
  });

  it('should keep the locale when previewing the unit', () => {
    spyOn(TestBed.inject(TeacherDataService), 'getPreviewUrl').and.returnValue('/preview/unit/1');
    spyOn(window, 'open');
    component['previewProject']();
    expect(window.open).toHaveBeenCalledWith('/es/preview/unit/1');
  });
});
