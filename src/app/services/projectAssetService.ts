'use strict';

import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { catchError, map, tap } from 'rxjs/operators';
import { forkJoin, BehaviorSubject, of } from 'rxjs';
import { ConfigService } from '../../assets/wise5/services/configService';
import { ProjectService } from '../../assets/wise5/services/projectService';
import { isAudio, isImage, isVideo } from '../../assets/wise5/common/file/file';

@Injectable()
export class ProjectAssetService {
  totalSizeMax = 0;
  projectAssets: BehaviorSubject<any> = new BehaviorSubject<any>(null);
  totalFileSize: BehaviorSubject<number> = new BehaviorSubject<number>(0);
  totalUnusedFileSize: BehaviorSubject<number> = new BehaviorSubject<number>(0);
  projectThumbnailFileName = 'project_thumb.png';
  private entityDecoder: HTMLTextAreaElement;
  private decodedEntities = new Map<string, string>();

  constructor(
    protected configService: ConfigService,
    protected http: HttpClient,
    protected projectService: ProjectService
  ) {
    this.getProjectAssets().subscribe((projectAssets) => {
      if (projectAssets != null) {
        this.calculateAssetUsage(projectAssets);
      }
    });
  }

  getProjectAssets(): BehaviorSubject<any> {
    return this.projectAssets;
  }

  setProjectAssets(projectAssets: any) {
    this.projectAssets.next(projectAssets);
  }

  getTotalFileSize(): BehaviorSubject<number> {
    return this.totalFileSize;
  }

  setTotalFileSize(totalFileSize: number) {
    this.totalFileSize.next(totalFileSize);
  }

  getTotalUnusedFileSize(): BehaviorSubject<number> {
    return this.totalUnusedFileSize;
  }

  setTotalUnusedFileSize(totalUnusedFileSize: number) {
    this.totalUnusedFileSize.next(totalUnusedFileSize);
  }

  getAssetUsagePercentage() {
    return (this.getTotalFileSize().getValue() / this.totalSizeMax) * 100;
  }

  getAssetUnusedPercentage() {
    return (this.getTotalUnusedFileSize().getValue() / this.totalSizeMax) * 100;
  }

  retrieveProjectAssets(): any {
    const url = this.configService.getConfigParam('projectAssetURL');
    return this.http.get(url).pipe(
      tap((projectAssets: any) => {
        this.totalSizeMax = this.configService.getConfigParam('projectAssetTotalSizeMax');
        this.injectFileTypeValues(projectAssets.files);
        this.setProjectAssets(projectAssets);
      })
    );
  }

  injectFileTypeValues(projectAssets: any[]) {
    projectAssets.forEach((projectAsset) => {
      if (isImage(projectAsset.fileName)) {
        projectAsset.fileType = 'image';
      } else if (isVideo(projectAsset.fileName)) {
        projectAsset.fileType = 'video';
      } else if (isAudio(projectAsset.fileName)) {
        projectAsset.fileType = 'audio';
      } else {
        projectAsset.fileType = 'other';
      }
    });
  }

  uploadAssets(files: any[]) {
    const url = this.configService.getConfigParam('projectAssetURL');
    const formData = new FormData();
    files.forEach((file: any) => formData.append('files', file, file.name));
    return this.http.post(url, formData).pipe(
      map((data: any) => {
        this.injectFileTypeValues(data.assetDirectoryInfo.files);
        this.setProjectAssets(data.assetDirectoryInfo);
        return data;
      })
    );
  }

  downloadAssetItem(assetItem: any) {
    window.open(
      `${this.configService.getConfigParam('projectAssetURL')}` +
        `/download?assetFileName=${assetItem.fileName}`
    );
  }

  deleteAssetItem(assetItem: any): any {
    const url = `${this.configService.getConfigParam('projectAssetURL')}/delete`;
    const params = new HttpParams().set('assetFileName', assetItem.fileName);
    return this.http.post(url, params).subscribe((projectAssets: any) => {
      this.injectFileTypeValues(projectAssets.files);
      this.setProjectAssets(projectAssets);
    });
  }

  calculateAssetUsage(assets: any = this.getProjectAssets().getValue()): void {
    const usedTextContent =
      this.withDecodedReferences(JSON.stringify(this.projectService.project)) +
      this.projectThumbnailFileName;
    const allTextFiles = this.getAllTextFiles(assets);
    if (allTextFiles.length == 0) {
      this.calculateUsedFiles(assets, usedTextContent);
    } else {
      this.retrieveTextFilesAndCalculateUsedFiles(assets, usedTextContent, allTextFiles);
    }
  }

  private getAllTextFiles(assets: any): any[] {
    const allTextFiles = [];
    for (const asset of assets.files) {
      const fileName = asset.fileName;
      if (this.isTextFile(fileName)) {
        allTextFiles.push(fileName);
      }
    }
    return allTextFiles;
  }

  private isTextFile(fileName: string): boolean {
    return (
      this.endsWith(fileName, '.html') ||
      this.endsWith(fileName, '.htm') ||
      this.endsWith(fileName, '.js')
    );
  }

  private endsWith(str: string, suffix: string): boolean {
    return str.substring(str.length - suffix.length) === suffix;
  }

  calculateUsedFiles(assets: any, usedTextContent: string) {
    let totalUnusedFilesSize = 0;
    for (const asset of assets.files) {
      const fileName = asset.fileName;
      if (usedTextContent.indexOf(fileName) != -1) {
        asset.used = true;
      } else {
        asset.used = false;
        totalUnusedFilesSize += asset.fileSize;
      }
    }
    this.setTotalFileSize(assets.totalFileSize);
    this.setTotalUnusedFileSize(totalUnusedFilesSize);
  }

  retrieveTextFilesAndCalculateUsedFiles(
    assets: any,
    usedTextContent: string,
    allTextFiles: any[]
  ) {
    this.getTextFiles(allTextFiles).subscribe((textFiles: any[]) => {
      if (textFiles.some((textFile) => textFile.body == null)) {
        this.markAllFilesUsed(assets);
      } else {
        const allUsedTextContent = this.getAllUsedTextContent(usedTextContent, textFiles);
        this.calculateUsedFiles(assets, allUsedTextContent);
      }
    });
  }

  // An asset loaded only by a text file that could not be read is indistinguishable from an unused
  // one, and a false "Not Used" invites deleting a file that is in use.
  private markAllFilesUsed(assets: any): void {
    console.warn('Could not read every text asset, so no asset is marked as not used');
    for (const asset of assets.files) {
      asset.used = true;
    }
    this.setTotalFileSize(assets.totalFileSize);
    this.setTotalUnusedFileSize(0);
  }

  /*
   * Loop through all the text files and check if there are any references to a text file from
   * content that is used. Each time a text file is found to be used, we will check all the assets
   * again to see if the new text file uses other text files. For example, if we find model.html to
   * be used we need to check all the assets again incase model.html uses a text file like model.js.
   */
  getAllUsedTextContent(usedTextContentSoFar: string, textFiles: any[]) {
    const usedTextFileNames = [];
    let foundNewUsedTextFile = true;
    while (foundNewUsedTextFile) {
      foundNewUsedTextFile = false;
      for (const textFile of textFiles) {
        const fileName = this.getFileNameFromURL(textFile.url);
        if (
          !this.isFileAlreadyAdded(usedTextFileNames, fileName) &&
          this.isFileReferencedInContent(usedTextContentSoFar, fileName)
        ) {
          usedTextFileNames.push(fileName);
          usedTextContentSoFar += this.withDecodedReferences(textFile.body);
          foundNewUsedTextFile = true;
        }
      }
    }
    return usedTextContentSoFar;
  }

  isFileAlreadyAdded(usedTextFilenames: any[], fileName: string) {
    return usedTextFilenames.includes(fileName);
  }

  isFileReferencedInContent(content: string, fileName: string) {
    return content.indexOf(fileName) != -1;
  }

  // A reference is not always stored as the file name: TinyMCE writes attribute values with named
  // entities (Q&amp;A.pdf, caf&eacute;.png) and its link dialog writes spaces as %20, and a URL
  // copied from the browser is percent-encoded. A decoded copy is searched alongside the original,
  // which still matches names that themselves contain % or &.
  private withDecodedReferences(text: string): string {
    const decoded = text
      .replace(/&(#\d+|#x[\da-f]+|[a-z][a-z\d]*);/gi, (entity) => this.decodeEntity(entity))
      .replace(/(%[\da-f]{2})+/gi, (encoded) => {
        try {
          return decodeURIComponent(encoded);
        } catch {
          return encoded;
        }
      });
    return decoded === text ? text : text + '\n' + decoded;
  }

  private decodeEntity(entity: string): string {
    if (!this.decodedEntities.has(entity)) {
      this.entityDecoder ??= document.createElement('textarea');
      this.entityDecoder.innerHTML = entity;
      this.decodedEntities.set(entity, this.entityDecoder.value);
    }
    return this.decodedEntities.get(entity);
  }

  getFileNameFromURL(url: string) {
    let fileName = '';
    const lastIndexOfSlash = url.lastIndexOf('/');
    if (lastIndexOfSlash == -1) {
      fileName = url;
    } else {
      fileName = url.substring(lastIndexOfSlash + 1);
    }
    return fileName;
  }

  getTextFiles(textFileNames: string[]): any {
    const requests = [];
    const projectAssetsDirectoryPath = this.configService.getProjectAssetsDirectoryPath();
    for (const textFileName of textFileNames) {
      // The response URL comes back percent-encoded, so the requested name is what gets matched
      // against the project. A failed request yields a null body instead of failing forkJoin.
      const url = `${projectAssetsDirectoryPath}/${textFileName}`;
      const request = this.http
        .get(`${projectAssetsDirectoryPath}/${encodeURIComponent(textFileName)}`, {
          observe: 'response',
          responseType: 'text'
        })
        .pipe(
          map((response) => ({ url, body: response.body ?? '' })),
          catchError(() => of({ url, body: null }))
        );
      requests.push(request);
    }
    return forkJoin(requests);
  }

  isProjectAssetsAvailable() {
    return this.getProjectAssets().getValue() != null;
  }
}
