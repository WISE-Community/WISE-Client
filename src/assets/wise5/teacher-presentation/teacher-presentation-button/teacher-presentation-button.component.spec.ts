import type { MockedObject } from 'vitest';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { MatDialog } from '@angular/material/dialog';
import { TeacherPresentationButtonComponent } from './teacher-presentation-button.component';
import { TeacherPresentationSelectionStore } from '../state/teacher-presentation-selection.store';
import { TeacherPresentationConfigService } from '../services/teacher-presentation-config.service';
import { ConfigService } from '../../services/configService';
import { TeacherDataService } from '../../services/teacherDataService';

describe('TeacherPresentationButtonComponent', () => {
  let component: TeacherPresentationButtonComponent;
  let fixture: ComponentFixture<TeacherPresentationButtonComponent>;
  let store: TeacherPresentationSelectionStore;
  let dialogSpy: Pick<MockedObject<MatDialog>, 'open'>;
  let configServiceSpy: Pick<MockedObject<ConfigService>, 'getPeriods' | 'getRunId'>;
  let teacherDataServiceSpy: Pick<MockedObject<TeacherDataService>, 'saveEvent'>;

  beforeEach(async () => {
    dialogSpy = {
      open: vi.fn().mockName('MatDialog.open')
    };
    dialogSpy.open.mockReturnValue({ afterClosed: () => of(undefined) } as any);
    configServiceSpy = {
      getPeriods: vi.fn().mockName('ConfigService.getPeriods'),
      getRunId: vi.fn().mockName('ConfigService.getRunId')
    };
    configServiceSpy.getPeriods.mockReturnValue([{ periodId: 10, periodName: 'Period 1' }]);
    teacherDataServiceSpy = {
      saveEvent: vi.fn().mockName('TeacherDataService.saveEvent')
    };
    teacherDataServiceSpy.saveEvent.mockReturnValue(Promise.resolve([]));

    await TestBed.configureTestingModule({
      imports: [TeacherPresentationButtonComponent],
      providers: [
        TeacherPresentationSelectionStore,
        {
          provide: TeacherPresentationConfigService,
          useValue: {
            getConfig: vi.fn().mockName('TeacherPresentationConfigService.getConfig'),
            saveConfig: vi.fn().mockName('TeacherPresentationConfigService.saveConfig')
          }
        },
        { provide: MatDialog, useValue: dialogSpy },
        { provide: ConfigService, useValue: configServiceSpy },
        { provide: TeacherDataService, useValue: teacherDataServiceSpy }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(TeacherPresentationButtonComponent);
    component = fixture.componentInstance;
    store = TestBed.inject(TeacherPresentationSelectionStore);
    component.store = store;
    component.node = { id: 'node1' } as any;
    component.component = { id: 'comp1', type: 'Discussion' } as any;
  });

  it('should be disabled when period is all periods (-1 or null)', () => {
    component.periodId = -1;
    store.select(100);
    fixture.detectChanges();

    expect(component.isDisabled).toBe(true);
    expect(component.tooltipText).toContain('Choose a specific period to present');
  });

  it('should be disabled when no posts or comments are selected', () => {
    component.periodId = 10;
    fixture.detectChanges();

    expect(component.isDisabled).toBe(true);
    expect(component.tooltipText).toContain('Check at least one post or comment to present');
  });

  it('should be enabled when a single period is chosen and at least one item is selected', () => {
    component.periodId = 10;
    store.select(100);
    fixture.detectChanges();

    expect(component.isDisabled).toBe(false);
    expect(component.tooltipText).toContain('Launch presentation view');
  });

  it('should open TeacherPresentationDialogComponent and log open and close events when clicked and enabled', () => {
    component.periodId = 10;
    component.periodName = 'Period 1';
    store.select(100);
    fixture.detectChanges();

    component.openPresentationDialog();

    expect(dialogSpy.open).toHaveBeenCalledTimes(1);
    const dialogArgs = vi.mocked(dialogSpy.open).mock.lastCall;
    expect(dialogArgs[1]?.data).toEqual(
      expect.objectContaining({
        nodeId: 'node1',
        periodId: 10,
        periodName: 'Period 1',
        store: store
      })
    );

    expect(teacherDataServiceSpy.saveEvent).toHaveBeenCalledWith(
      'ClassroomMonitor',
      'node1',
      'comp1',
      'Discussion',
      'TeacherPresentation',
      'TeacherPresentationOpened',
      {
        periodId: 10,
        totalResponsesSelected: 1
      }
    );

    expect(teacherDataServiceSpy.saveEvent).toHaveBeenCalledWith(
      'ClassroomMonitor',
      'node1',
      'comp1',
      'Discussion',
      'TeacherPresentation',
      'TeacherPresentationClosed',
      expect.objectContaining({
        periodId: 10,
        durationMs: expect.any(Number)
      })
    );
  });

  it('should log correct counts when presenting Ideas', () => {
    component.periodId = 10;
    component.component = { id: 'comp1', type: 'OpenResponse' } as any;
    store.init(1, 10, 'node1', 'comp1', 'OpenResponse', 'Ideas');
    store.toggleIdea('idea1');
    fixture.detectChanges();

    component.openPresentationDialog();

    expect(teacherDataServiceSpy.saveEvent).toHaveBeenCalledWith(
      'ClassroomMonitor',
      'node1',
      'comp1',
      'OpenResponse',
      'TeacherPresentation',
      'TeacherPresentationOpened',
      {
        periodId: 10,
        totalIdeasSelected: 1,
        totalResponsesSelected: 0
      }
    );
  });
});
