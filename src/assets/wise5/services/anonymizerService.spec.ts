import { TestBed } from '@angular/core/testing';
import { AnonymizerService } from './anonymizerService';
import { ConfigService } from './configService';

describe('AnonymizerService', () => {
  let service: AnonymizerService;
  let configServiceSpy: jasmine.SpyObj<ConfigService>;

  beforeEach(() => {
    configServiceSpy = jasmine.createSpyObj('ConfigService', [
      'getRunId',
      'getClassmateUserInfos'
    ]);
    configServiceSpy.getRunId.and.returnValue(1);
    configServiceSpy.getClassmateUserInfos.and.returnValue([
      { workgroupId: 99, periodId: 20 },
      { workgroupId: 11, periodId: 10 },
      { workgroupId: 13, periodId: 10 }
    ]);

    TestBed.configureTestingModule({
      providers: [AnonymizerService, { provide: ConfigService, useValue: configServiceSpy }]
    });
    service = TestBed.inject(AnonymizerService);
  });

  it('should filter workgroup ids by periodId and append unknown workgroup ids', () => {
    expect(service.getAnonymousWorkgroupIdOrder(10, 11)).toEqual([11, 13]);
    expect(service.getAnonymousWorkgroupIdOrder(10, 42)).toEqual([11, 13, 42]);
  });

  it('should include all periods when periodId is -1', () => {
    expect(service.getAnonymousWorkgroupIdOrder(-1, 99)).toEqual([99, 11, 13]);
  });

  it('should keep stable anonymous names even if the roster changes', () => {
    const first = service.getAnonymousWorkgroupName(10, 13);
    expect(first).toEqual('Anonymous Lion');

    configServiceSpy.getClassmateUserInfos.and.returnValue([{ workgroupId: 13, periodId: 10 }]);
    expect(service.getAnonymousWorkgroupName(10, 13)).toEqual(first);
  });
});
