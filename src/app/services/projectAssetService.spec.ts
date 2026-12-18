import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { ConfigService } from '../../assets/wise5/services/configService';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ProjectAssetService } from './projectAssetService';
import { StudentTeacherCommonServicesModule } from '../student-teacher-common-services.module';
import {
  HttpClient,
  HttpErrorResponse,
  HttpResponse,
  provideHttpClient,
  withInterceptorsFromDi
} from '@angular/common/http';
import { of, throwError } from 'rxjs';
import { ProjectService } from '../../assets/wise5/services/projectService';
let service: ProjectAssetService;
let configService: ConfigService;
let http: HttpTestingController;
let spongeBobAndPatrickAssets: any;

describe('ProjectAssetService', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
    imports: [StudentTeacherCommonServicesModule],
    providers: [ProjectAssetService, provideHttpClient(withInterceptorsFromDi()), provideHttpClientTesting()]
});
    http = TestBed.inject(HttpTestingController);
    configService = TestBed.inject(ConfigService);
    service = TestBed.inject(ProjectAssetService);
    spyOn(configService, 'getConfigParam').and.callFake((param) => {
      if (param === 'projectAssetURL') {
        return '/author/project/asset/1';
      } else if (param === 'projectAssetTotalSizeMax') {
        return 10000;
      }
      return '';
    });
    spongeBobAndPatrickAssets = {
      files: [
        { fileName: 'spongebob.png', fileSize: 1000 },
        { fileName: 'patrick.png', fileSize: 2000 }
      ],
      totalFileSize: 3000
    };
  });

  retrieveProjectAssets();
  uploadAssets();
  downloadAssetItem();
  deleteAssetItem();
  calculateAssetUsage();
  retrieveTextFilesAndCalculateUsedFiles();
  getAllUsedTextContent();
  isFileAlreadyAdded();
  calculateUsedFiles();
  getFileNameFromURL();
  getTextFiles();
  injectFileTypeValues();
});

function retrieveProjectAssets() {
  it('should make a request to retrieve project assets', fakeAsync(() => {
    service.retrieveProjectAssets().subscribe();
    const request = http.expectOne({ url: '/author/project/asset/1', method: 'GET' });
    request.flush(spongeBobAndPatrickAssets);
    expect(service.totalSizeMax).toEqual(10000);
    expect(service.getProjectAssets().getValue()).toEqual(spongeBobAndPatrickAssets);
  }));
}

function uploadAssets() {
  it('should make a request to upload assets', fakeAsync(() => {
    const files = [new File([''], 'spongebob.png'), new File([''], 'patrick.png')];
    const result = {
      assetDirectoryInfo: spongeBobAndPatrickAssets,
      success: [],
      error: []
    };
    service.uploadAssets(files).subscribe((data) => {
      expect(data).toEqual(result);
    });
    const request = http.expectOne({ url: '/author/project/asset/1', method: 'POST' });
    request.flush(result);
    expect(service.getProjectAssets().getValue()).toEqual(result.assetDirectoryInfo);
  }));
}

function downloadAssetItem() {
  it('should make a request to download an asset item', () => {
    spyOn(window, 'open');
    service.downloadAssetItem({ fileName: 'spongebob.png' });
    expect(window.open).toHaveBeenCalledWith(
      '/author/project/asset/1/download?assetFileName=spongebob.png'
    );
  });
}

function deleteAssetItem() {
  it('should make a request to delete an asset item', fakeAsync(() => {
    service.setProjectAssets(spongeBobAndPatrickAssets);
    const assetItem = { fileName: 'patrick.png' };
    service.deleteAssetItem(assetItem);
    const request = http.expectOne({ url: '/author/project/asset/1/delete', method: 'POST' });
    const response = {
      files: [{ fileName: 'spongebob.png', fileSize: 1000 }],
      totalFileSize: 1
    };
    request.flush(response);
    tick();
    expect(service.getProjectAssets().getValue()).toEqual(response);
  }));
}

function calculateAssetUsage() {
  it('should calculate asset usage when there are no text files', fakeAsync(() => {
    spyOn(service, 'calculateUsedFiles');
    service.calculateAssetUsage(spongeBobAndPatrickAssets);
    expect(service.calculateUsedFiles).toHaveBeenCalled();
  }));
  it('should calculate asset usage when there are text files', fakeAsync(() => {
    const assets = {
      files: [
        { fileName: 'spongebob.png', fileSize: 1000 },
        { fileName: 'patrick.png', fileSize: 1000 },
        { fileName: 'model.html', fileSize: 1000 },
        { fileName: 'model.js', fileSize: 1000 }
      ],
      totalFileSize: 4000
    };
    spyOn(service, 'retrieveTextFilesAndCalculateUsedFiles');
    service.calculateAssetUsage(assets);
    expect(service.retrieveTextFilesAndCalculateUsedFiles).toHaveBeenCalled();
  }));
  it('should count a file referenced with spaces written as %20 as used', () => {
    expectUsedFlags('<a href="doc%20(2).pdf">doc</a>', {
      'doc (2).pdf': true,
      'doc (3).pdf': false
    });
  });
  it('should count files referenced as percent-encoded URLs as used', () => {
    expectUsedFlags('<a href="%E8%AC%9B%E7%BE%A9%201.pdf">a</a><a href="q%26a%20%231.pdf">b</a>', {
      '講義 1.pdf': true,
      'q&a #1.pdf': true
    });
  });
  it('should count files referenced with HTML entities as used', () => {
    expectUsedFlags(
      '<a href="Q&amp;A.pdf">a</a><img src="caf&eacute;.png"><a href="r&eacute;sum&eacute;%201.pdf">b</a>',
      { 'Q&A.pdf': true, 'café.png': true, 'résumé 1.pdf': true }
    );
  });
  it('should still count literal references and leave unreferenced files unused', () => {
    expectUsedFlags('<img src="raw (3).png"><img src="細胞.png"><img src="100%.png">%E8%zz', {
      'raw (3).png': true,
      '細胞.png': true,
      '100%.png': true,
      'unused.png': false
    });
  });
  it('should calculate asset usage with usedTextContent containing project_thumb.png', () => {
    spyOn(service, 'calculateUsedFiles');
    service.calculateAssetUsage(spongeBobAndPatrickAssets);
    const usedTextContent = 'null' + service.projectThumbnailFileName;
    expect(service.calculateUsedFiles).toHaveBeenCalledWith(
      spongeBobAndPatrickAssets,
      usedTextContent
    );
  });
}

function calculateUsedFiles() {
  it('should calculate used files when none are used', () => {
    const usedTextContent = '';
    service.calculateUsedFiles(spongeBobAndPatrickAssets, usedTextContent);
    expect(service.getTotalFileSize().getValue()).toEqual(3000);
    expect(service.getTotalUnusedFileSize().getValue()).toEqual(3000);
  });
  it('should calculate used files when one is used', () => {
    const usedTextContent = 'spongebob.png';
    service.calculateUsedFiles(spongeBobAndPatrickAssets, usedTextContent);
    expect(service.getTotalFileSize().getValue()).toEqual(3000);
    expect(service.getTotalUnusedFileSize().getValue()).toEqual(2000);
  });
  it('should calculate used files when all are used', () => {
    const usedTextContent = 'spongebob.png,patrick.png';
    service.calculateUsedFiles(spongeBobAndPatrickAssets, usedTextContent);
    expect(service.getTotalFileSize().getValue()).toEqual(3000);
    expect(service.getTotalUnusedFileSize().getValue()).toEqual(0);
  });
}

function expectUsedFlags(html: string, expected: { [fileName: string]: boolean }) {
  TestBed.inject(ProjectService).project = { html };
  const assets = {
    files: Object.keys(expected).map((fileName) => ({ fileName, fileSize: 1 })),
    totalFileSize: Object.keys(expected).length
  };
  service.calculateAssetUsage(assets);
  expect(Object.fromEntries(assets.files.map((file: any) => [file.fileName, file.used]))).toEqual(
    expected
  );
  expect(service.getTotalUnusedFileSize().getValue()).toEqual(
    Object.values(expected).filter((used) => !used).length
  );
}

function retrieveTextFilesAndCalculateUsedFiles() {
  it('should retrieve text files and calculate used files', fakeAsync(() => {
    const usedTextContent = '{}';
    const allTextFiles = ['model.html', 'model.js'];
    const textFile1 = { url: 'model.html', body: '<html></html>' };
    const textFile2 = { url: 'model.js', body: 'let a = 0;' };
    const allUsedTextContent = usedTextContent + textFile1.body + textFile2.body;
    spyOn(service, 'getAllUsedTextContent').and.returnValue(allUsedTextContent);
    spyOn(service, 'calculateUsedFiles');
    service.retrieveTextFilesAndCalculateUsedFiles(
      spongeBobAndPatrickAssets,
      usedTextContent,
      allTextFiles
    );
    const request1 = http.expectOne({ url: 'assets/model.html', method: 'GET' });
    const request2 = http.expectOne({ url: 'assets/model.js', method: 'GET' });
    request1.flush(textFile1);
    request2.flush(textFile2);
    expect(service.getAllUsedTextContent).toHaveBeenCalled();
    expect(service.calculateUsedFiles).toHaveBeenCalledWith(
      spongeBobAndPatrickAssets,
      allUsedTextContent
    );
  }));
  it('should search a text file whose name the browser percent-encodes', () => {
    serveTextFiles({ '模型 (1).html': '<img src="sprite.png">' });
    expectUsedFlagsAfterFetch('{"src":"模型 (1).html"}', {
      '模型 (1).html': true,
      'sprite.png': true,
      'unused.png': false
    });
  });
  it('should search a text file the project references in percent-encoded form', () => {
    serveTextFiles({ '模型.html': '<img src="sprite.png">' });
    expectUsedFlags('<iframe src="%E6%A8%A1%E5%9E%8B.html"></iframe>', {
      '模型.html': true,
      'sprite.png': true,
      'unused.png': false
    });
  });
  it('should fetch a text file whose name contains #', () => {
    serveTextFiles({ 'lesson#2.html': '<img src="sprite.png">' });
    expectUsedFlagsAfterFetch('{"src":"lesson#2.html"}', { 'lesson#2.html': true, 'sprite.png': true });
  });
  it('should mark no asset as not used when a text file cannot be fetched', () => {
    serveTextFiles({ 'model.html': '<img src="a.png">' });
    expectUsedFlagsAfterFetch('{"src":"model.html"}', {
      'model.html': true,
      'gone.html': true,
      'a.png': true,
      'unused.png': true
    });
    expect(service.getTotalUnusedFileSize().getValue()).toEqual(0);
  });
}

// Stands in for the browser and server: the request path is decoded to find the file, and the
// response URL is the serialized, percent-encoded form the browser reports.
function serveTextFiles(files: { [fileName: string]: string }) {
  spyOn(TestBed.inject(HttpClient), 'get').and.callFake(((url: string) => {
    const resolved = new URL(url, 'http://localhost/');
    const path = resolved.pathname;
    const fileName = decodeURIComponent(path.substring(path.lastIndexOf('/') + 1));
    return fileName in files
      ? of(new HttpResponse({ body: files[fileName], url: resolved.href }))
      : throwError(() => new HttpErrorResponse({ status: 404, url: resolved.href }));
  }) as any);
}

function expectUsedFlagsAfterFetch(usedTextContent: string, expected: { [fileName: string]: boolean }) {
  const fileNames = Object.keys(expected);
  const assets = {
    files: fileNames.map((fileName) => ({ fileName, fileSize: 1 })),
    totalFileSize: 0
  };
  const textFileNames = fileNames.filter((fileName) => /\.(html?|js)$/.test(fileName));
  service.retrieveTextFilesAndCalculateUsedFiles(assets, usedTextContent, textFileNames);
  expect(Object.fromEntries(assets.files.map((file: any) => [file.fileName, file.used]))).toEqual(
    expected
  );
}

function getAllUsedTextContent() {
  it('should get all used text content when none of the text files are used', () => {
    const usedTextContentSoFar = '{}';
    const textFiles = [{ url: 'model.html', body: '<html></html>' }];
    const usedTextContent = service.getAllUsedTextContent(usedTextContentSoFar, textFiles);
    expect(usedTextContent).toEqual('{}');
  });
  it('should get all used text content when one of the text files are used', () => {
    const usedTextContentSoFar = '{url:"model.html"}';
    const textFiles = [{ url: 'model.html', body: '<html></html>' }];
    const usedTextContent = service.getAllUsedTextContent(usedTextContentSoFar, textFiles);
    expect(usedTextContent).toEqual('{url:"model.html"}<html></html>');
  });
  it('should get all used text content when one text file references another text file', () => {
    const usedTextContentSoFar = '{url:"model.html"}';
    const textFiles = [
      { url: 'model.js', body: 'let a = 0;' },
      { url: 'model.html', body: '<html><script src="model.js"></script></html>' }
    ];
    const usedTextContent = service.getAllUsedTextContent(usedTextContentSoFar, textFiles);
    expect(usedTextContent).toEqual(
      '{url:"model.html"}<html><script src="model.js"></script></html>let a = 0;'
    );
  });
}

function isFileAlreadyAdded() {
  it('should check if file is already added when there are no used text file names', () => {
    const usedTextFileNames = [];
    const fileName = 'model2.html';
    expect(service.isFileAlreadyAdded(usedTextFileNames, fileName)).toEqual(false);
  });
  it('should check if file is already added when it has not been added', () => {
    const usedTextFileNames = ['model1.html'];
    const fileName = 'model2.html';
    expect(service.isFileAlreadyAdded(usedTextFileNames, fileName)).toEqual(false);
  });
  it('should check if file is already added when it has been added', () => {
    const usedTextFileNames = ['model1.html', 'model2.html'];
    const fileName = 'model2.html';
    expect(service.isFileAlreadyAdded(usedTextFileNames, fileName)).toEqual(true);
  });
}

function getFileNameFromURL() {
  it('should get file name from URL when the URL is an absolute path', () => {
    expect(service.getFileNameFromURL('/curriculum/1/assets/spongebob.png')).toEqual(
      'spongebob.png'
    );
  });
  it('should get file name from URL when URL is just the file name', () => {
    expect(service.getFileNameFromURL('spongebob.png')).toEqual('spongebob.png');
  });
}

function getTextFiles() {
  it('should get text files', fakeAsync(() => {
    const url1 = 'assets/model1.html';
    const url2 = 'assets/model2.html';
    const text1 = 'text from model1';
    const text2 = 'text from model2';
    const textFileNames = ['model1.html', 'model2.html'];
    service.getTextFiles(textFileNames).subscribe((textFiles) => {
      expect(textFiles[0].url).toEqual(url1);
      expect(textFiles[1].url).toEqual(url2);
      expect(textFiles[0].body).toEqual(text1);
      expect(textFiles[1].body).toEqual(text2);
    });
    const request1 = http.expectOne({ url: url1, method: 'GET' });
    const request2 = http.expectOne({ url: url2, method: 'GET' });
    const result1 = text1;
    const result2 = text2;
    request1.flush(result1);
    request2.flush(result2);
  }));
}

function injectFileTypeValues() {
  it('should inject file type values', () => {
    const files: any = [
      { fileName: 'spongebob.png' },
      { fileName: 'squidward.mp4' },
      { fileName: 'plankton.pdf' }
    ];
    service.injectFileTypeValues(files);
    expect(files[0].fileType).toEqual('image');
    expect(files[1].fileType).toEqual('video');
    expect(files[2].fileType).toEqual('other');
  });
}
