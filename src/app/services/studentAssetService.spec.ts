import { fakeAsync, TestBed, tick } from '@angular/core/testing';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { StudentAssetService } from '../../assets/wise5/services/studentAssetService';
import { ConfigService } from '../../assets/wise5/services/configService';
import { provideHttpClient, withInterceptorsFromDi } from '@angular/common/http';

let configService: ConfigService;
let service: StudentAssetService;
let http: HttpTestingController;
const studentAssetURL = '/student/asset/123';
const workgroupId = 1;
const periodId = 256;
let asset1, asset2;

describe('StudentAssetService', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [],
      providers: [
        StudentAssetService,
        ConfigService,
        provideHttpClient(withInterceptorsFromDi()),
        provideHttpClientTesting()
      ]
    });
    http = TestBed.inject(HttpTestingController);
    service = TestBed.inject(StudentAssetService);
    configService = TestBed.inject(ConfigService);
  });
  initialize();
  retrieveAssets();
  deleteAsset();
});

function initialize() {
  asset1 = { id: 1, fileName: 'wise.png', url: '/curriculum/1/wise.png' };
  asset2 = { id: 2, fileName: 'wiser.png', url: '/curriculum/1/wiser.png' };
}

function retrieveAssets() {
  describe('retrieveAssets', () => {
    beforeEach(() => {
      vi.spyOn(configService, 'getWorkgroupId').mockReturnValue(workgroupId);
      vi.spyOn(configService, 'getConfigParam').mockImplementation((param) => {
        if (param === 'mode') return 'studentRun';
        if (param === 'studentAssetsURL') return studentAssetURL;
        throw new Error(`Unexpected config param: ${param}`);
      });
    });
    retrieveAssets_StudentMode_FetchAssetsAndSetAttributes();
  });
}

function deleteAsset() {
  describe('deleteAsset', () => {
    beforeEach(() => {
      vi.spyOn(configService, 'getWorkgroupId').mockReturnValue(workgroupId);
      vi.spyOn(configService, 'getPeriodId').mockReturnValue(periodId);
      vi.spyOn(configService, 'getConfigParam').mockImplementation((param) => {
        if (param === 'mode') return 'studentRun';
        if (param === 'studentAssetsURL') return studentAssetURL;
        throw new Error(`Unexpected config param: ${param}`);
      });
    });
    deleteAsset_StudentMode_DeleteAsset();
  });
}

function retrieveAssets_StudentMode_FetchAssetsAndSetAttributes() {
  it('should fetch assets and set attributes', () => {
    service.retrieveAssets().then((response) => {
      expect(response.length).toEqual(1);
      expect(response[0].type).toEqual('image');
    });
    http.expectOne(`${studentAssetURL}/${workgroupId}`).flush([asset1]);
  });
}

function deleteAsset_StudentMode_DeleteAsset() {
  it('should delete', fakeAsync(() => {
    service.allAssets = [asset2];
    expect(service.allAssets.length).toEqual(1);
    service.deleteAsset(asset2);
    const request = http.expectOne((req): boolean => {
      return req.url.startsWith(`${studentAssetURL}/delete`);
    });
    expect(request.request.method).toEqual('DELETE');
    expect(request.request.params.get('studentAssetId')).toEqual('2' as any);
    expect(request.request.params.get('clientDeleteTime')).toBeDefined();
    request.flush({});
    tick();
    expect(service.allAssets.length).toEqual(0);
  }));
}
