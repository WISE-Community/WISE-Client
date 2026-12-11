import { TestBed } from '@angular/core/testing';
import { AnonymizerService } from './anonymizerService';
import { ConfigService } from './configService';

describe('AnonymizerService', () => {
  let service: AnonymizerService;
  const configServiceSpy = {
    getRunId: vi.fn().mockName('ConfigService.getRunId'),
    getClassmateUserInfos: vi.fn().mockName('ConfigService.getClassmateUserInfos')
  };

  beforeEach(() => {
    configServiceSpy.getRunId.mockReturnValue(1);
    configServiceSpy.getClassmateUserInfos.mockReturnValue([
      { workgroupId: 99, periodId: 20 },
      { workgroupId: 11, periodId: 10 },
      { workgroupId: 13, periodId: 10 }
    ]);

    TestBed.configureTestingModule({
      providers: [AnonymizerService, { provide: ConfigService, useValue: configServiceSpy }]
    });
    service = TestBed.inject(AnonymizerService);
  });

  it('should assign period-scoped anonymous names and handle workgroups not in the roster', () => {
    expect(service.getAnonymousWorkgroupName(10, 11)).toEqual('Anonymous Tiger');
    expect(service.getAnonymousWorkgroupName(10, 13)).toEqual('Anonymous Lion');
    expect(service.getAnonymousWorkgroupName(10, 42)).toEqual('Anonymous Fox');
  });

  it('should assign anonymous names across all periods when periodId is -1', () => {
    expect(service.getAnonymousWorkgroupName(-1, 99)).toEqual('Anonymous Tiger');
    expect(service.getAnonymousWorkgroupName(-1, 11)).toEqual('Anonymous Lion');
    expect(service.getAnonymousWorkgroupName(-1, 13)).toEqual('Anonymous Fox');
  });

  it('should keep stable anonymous names even if the roster changes', () => {
    const first = service.getAnonymousWorkgroupName(10, 13);
    expect(first).toEqual('Anonymous Lion');

    configServiceSpy.getClassmateUserInfos.mockReturnValue([{ workgroupId: 13, periodId: 10 }]);
    expect(service.getAnonymousWorkgroupName(10, 13)).toEqual(first);
  });
});
