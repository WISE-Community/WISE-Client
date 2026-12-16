import { Component, Input, OnInit } from '@angular/core';
import { Location } from '@angular/common';
import { getAvatarColorForWorkgroupId } from '../../../common/workgroup/workgroup';
import { ConfigService } from '../../../services/configService';
import { SessionService } from '../../../services/sessionService';
import { TeacherProjectService } from '../../../services/teacherProjectService';
import { Router } from '@angular/router';
import { ProjectLocale } from '../../../../../app/domain/projectLocale';
import { Language } from '../../../../../app/domain/language';
import { Subscription } from 'rxjs';
import { TeacherDataService } from '../../../services/teacherDataService';
import { NotifyAuthorService } from '../../../services/notifyAuthorService';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatButtonModule } from '@angular/material/button';
import { ProjectLanguageChooserComponent } from '../../../../../app/common/project-language-chooser/project-language-chooser.component';
import { MatMenuModule } from '@angular/material/menu';
import { MatToolbarModule } from '@angular/material/toolbar';

@Component({
  imports: [
    MatButtonModule,
    MatIconModule,
    MatMenuModule,
    MatToolbarModule,
    MatTooltipModule,
    ProjectLanguageChooserComponent
  ],
  selector: 'at-top-bar',
  styleUrl: './top-bar.component.scss',
  templateUrl: './top-bar.component.html'
})
export class TopBarComponent implements OnInit {
  protected avatarColor: any;
  protected hasTranslations: boolean;
  protected homeUrl: string;
  @Input() logoPath: string;
  @Input() projectId: number;
  protected projectInfo: string;
  protected projectLocale: ProjectLocale;
  protected projectTitle: string;
  @Input() runId: number;
  @Input() runCode: string;
  private subscriptions = new Subscription();
  protected userInfo: any;
  protected workgroupId: number;

  constructor(
    private configService: ConfigService,
    private dataService: TeacherDataService,
    private location: Location,
    private notifyAuthorService: NotifyAuthorService,
    private projectService: TeacherProjectService,
    private router: Router,
    private sessionService: SessionService
  ) {}

  ngOnInit(): void {
    this.workgroupId = this.configService.getWorkgroupId();
    if (this.workgroupId == null) {
      this.workgroupId = 100 * Math.random();
    }
    this.avatarColor = getAvatarColorForWorkgroupId(this.workgroupId);
    this.userInfo = this.configService.getMyUserInfo();
    this.homeUrl = this.location.prepareExternalUrl(
      `${this.configService.getContextPath()}/teacher`
    );
    this.subscriptions.add(
      this.projectService.projectSaved$.subscribe(() => {
        this.updateTranslationModel();
        this.setTitle();
      })
    );
  }

  private updateTranslationModel(): void {
    this.projectLocale = this.projectService.getLocale();
    this.hasTranslations = this.projectLocale.hasTranslations();
  }

  private setTitle(): void {
    this.projectTitle = this.projectService.getProjectTitle();
  }

  ngOnDestroy(): void {
    this.subscriptions.unsubscribe();
  }

  ngOnChanges(): void {
    if (this.projectId) {
      this.projectInfo = this.getProjectInfo();
      this.updateTranslationModel();
    } else {
      this.hasTranslations = false;
    }
    this.setTitle();
  }

  private getProjectInfo(): string {
    let projectInfo = $localize`ID: ${this.projectId}`;
    if (this.runId) {
      projectInfo += ` | ` + $localize`Run ID: ${this.runId} | Access Code: ${this.runCode}`;
    }
    return projectInfo;
  }

  protected previewProject(): void {
    let previewUrl = this.configService.getConfigParam('previewProjectURL');
    const nodeId = this.dataService.getCurrentNodeId();
    if (nodeId != null) {
      previewUrl += `/${nodeId}`;
    }
    window.open(this.location.prepareExternalUrl(previewUrl));
  }

  protected showHelp(): void {
    window.open(
      'https://docs.google.com/document/d/1G8lVtiUlGXLRAyFOvkEdadHYhJhJLW4aor9dol2VzeU',
      '_blank'
    );
  }

  protected switchToGradingView(): void {
    if (/unit\/(\d*)\/node\/(\w*)$/.test(this.router.url)) {
      this.router.navigate([
        '/teacher/manage/unit',
        this.runId,
        'node',
        this.router.url.match(/\/node\/(\w+)$/)[1]
      ]);
    } else {
      this.router.navigate(['/teacher/manage/unit', this.runId]);
    }
  }

  protected goHome(): void {
    this.notifyAuthorService.editEnd(this.projectId).then(() => {
      this.sessionService.goHome();
    });
  }

  protected logOut(): void {
    this.sessionService.logOut();
  }

  protected changeLanguage(language: Language): void {
    this.projectService.setCurrentLanguage(language);
    this.projectService.uiChanged();
  }
}
