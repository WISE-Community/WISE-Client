import { ComponentFixture, fakeAsync, TestBed, tick } from '@angular/core/testing';
import { StudentAssetsComponent } from './student-assets.component';
import { StudentAssetService } from '../../../services/studentAssetService';
import { ComponentContent } from '../../../common/ComponentContent';
import { Component } from '../../../common/Component';
import { MockProvider } from 'ng-mocks';
import { ConfigService } from '../../../services/configService';

describe('StudentAssetsComponent', () => {
  let component: StudentAssetsComponent;
  let assetFile1: any;
  let assetFile2: any;
  const fileName1 = 'filename1.jpg';
  const fileName2 = 'filename2.jpg';
  const filePath1 = '/path/to/filename1.jpg';
  const filePath2 = '/path/to/filename2.jpg';
  let fixture: ComponentFixture<StudentAssetsComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [StudentAssetsComponent],
      providers: [MockProvider(ConfigService), MockProvider(StudentAssetService, { allAssets: [] })]
    }).compileComponents();
  });

  beforeEach(() => {
    vi.spyOn(TestBed.inject(StudentAssetService), 'retrieveAssets').mockReturnValue(
      Promise.resolve([])
    );
    fixture = TestBed.createComponent(StudentAssetsComponent);
    assetFile1 = createAssetFile(fileName1, filePath1);
    assetFile2 = createAssetFile(fileName2, filePath2);
    component = fixture.componentInstance;
    component.component = new Component({ type: 'Draw' } as ComponentContent, 'node1');
    fixture.detectChanges();
  });

  function createAssetFile(fileName: string, filePath: string): any {
    return {
      fileName: fileName,
      filePath: filePath
    };
  }

  it('should upload student assets', fakeAsync(() => {
    const uploadAssetSpy = spyOnUploadAsset();
    const files = [assetFile1, assetFile2];
    component['uploadStudentAssets'](files);
    tick();
    expect(uploadAssetSpy).toHaveBeenCalledTimes(2);
  }));

  it('should attach student asset if component accepts assets', () => {
    const broadcastAttachStudentAssetSpy = spyOnBroadcastAttachStudentAsset();
    component['attachStudentAsset'](assetFile1);
    expect(broadcastAttachStudentAssetSpy).toHaveBeenCalled();
  });

  it('should not attach student asset if component does not accept assets', () => {
    component.component = new Component({ type: 'MultipleChoice' } as ComponentContent, 'node1');
    const broadcastAttachStudentAssetSpy = spyOnBroadcastAttachStudentAsset();
    component['attachStudentAsset'](assetFile1);
    expect(broadcastAttachStudentAssetSpy).not.toHaveBeenCalled();
  });

  function spyOnUploadAsset() {
    return vi
      .spyOn(TestBed.inject(StudentAssetService), 'uploadAsset')
      .mockReturnValue(Promise.resolve({}));
  }

  function spyOnBroadcastAttachStudentAsset() {
    return vi
      .spyOn(TestBed.inject(StudentAssetService), 'broadcastAttachStudentAsset')
      .mockImplementation(() => {});
  }
});
