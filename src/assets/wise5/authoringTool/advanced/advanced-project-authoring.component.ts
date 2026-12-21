import { CdkTextareaAutosize } from '@angular/cdk/text-field';
import { Component, ElementRef, HostListener, OnDestroy, ViewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatDialog } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatRadioModule } from '@angular/material/radio';
import { MatTooltipModule } from '@angular/material/tooltip';
import { isValidJSONString } from '../../common/string/string';
import { ConfigService } from '../../services/configService';
import { NotificationService } from '../../services/notificationService';
import { TeacherProjectService } from '../../services/teacherProjectService';
import { RubricAuthoringComponent } from '../rubric/rubric-authoring.component';
import { MatTabChangeEvent, MatTabsModule } from '@angular/material/tabs';
import { MilestonesAuthoringComponent } from '../milestones-authoring/milestones-authoring.component';
import { EditUnitTypeComponent } from '../edit-unit-type/edit-unit-type.component';
import { UserService } from '../../../../app/services/user.service';
import { JsonInvalidTabsTooltipDirective } from '../../../../app/authoring-tool/edit-component-json/json-invalid-tabs-tooltip.directive';
import { DialogWithConfirmComponent } from '../../directives/dialog-with-confirm/dialog-with-confirm.component';
import { firstValueFrom, Subscription, timer } from 'rxjs';

@Component({
  imports: [
    CdkTextareaAutosize,
    EditUnitTypeComponent,
    FormsModule,
    JsonInvalidTabsTooltipDirective,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatRadioModule,
    MatTabsModule,
    MatTooltipModule,
    MilestonesAuthoringComponent,
    RubricAuthoringComponent
  ],
  templateUrl: 'advanced-project-authoring.component.html'
})
export class AdvancedProjectAuthoringComponent implements OnDestroy {
  @ViewChild('projectJSONEditor') private projectJSONEditor: ElementRef<HTMLTextAreaElement>;
  private pendingJSONSave: Subscription | undefined;
  private saveInProgress: Promise<any> | null = null;
  protected isMyUnit: boolean;
  protected metadata: any;
  protected navigationType: 'default' | 'tab';
  protected projectJSONString: string;
  protected savedProjectJSONString: string;
  protected isProjectJSONValid: boolean = true;
  protected publishUnitUrl;
  protected selectedTab: number;

  constructor(
    private configService: ConfigService,
    private dialog: MatDialog,
    private notificationService: NotificationService,
    private projectService: TeacherProjectService,
    private userService: UserService
  ) {}

  ngOnInit(): void {
    this.metadata = this.projectService.getProjectMetadata();
    if (this.metadata.unitType == null) {
      this.metadata.unitType = 'Platform';
    }
    this.navigationType = this.projectService.project.theme ?? 'default';
    this.projectJSONString = JSON.stringify(this.projectService.project, null, 4);
    this.savedProjectJSONString = this.projectJSONString;
    this.projectJSONStringChanged(this.projectJSONString);
    this.publishUnitUrl = `${this.configService.getContextPath()}/contact?projectId=${this.configService.getProjectId()}&publish=true`;
    this.isMyUnit = this.metadata.authors.some(
      (author) => author.id === this.userService.getUserId()
    );
  }

  ngOnDestroy(): void {
    this.pendingJSONSave?.unsubscribe();
  }

  protected tabChanged(event: MatTabChangeEvent): void {
    if (event.index === 2) {
      this.showJSON();
    } else {
      this.hideJSON();
    }
  }

  private showJSON(): void {
    this.notificationService.showJSONValidMessage();
  }

  private hideJSON(): void {
    if (isValidJSONString(this.projectJSONString)) {
      this.notificationService.hideJSONValidMessage();
    } else if (
      confirm(
        $localize`The JSON is invalid. Invalid JSON will not be saved.\nClick "OK" to revert back to the last valid JSON.\nClick "Cancel" to keep the invalid JSON open so you can fix it.`
      )
    ) {
      this.notificationService.hideJSONValidMessage();
      this.selectedTab = 2; // re-open JSON tab so user can review JSON
    }
  }

  protected saveProjectJSONString(): Promise<any> | void {
    this.projectJSONStringChanged(this.projectJSONString);
    if (!this.isProjectJSONValid) {
      this.notificationService.showJSONInvalidMessage();
    } else if (this.saveInProgress != null) {
      return this.saveAfterCurrentProjectSave(this.saveInProgress);
    } else if (this.hasUnsavedProjectJSONChanges()) {
      return this.startProjectJSONSave();
    }
  }

  private saveAfterCurrentProjectSave(saveInProgress: Promise<any>): Promise<any> {
    const saveLatestJSON = () => this.saveProjectJSONString();
    return saveInProgress.then(saveLatestJSON, (error) => {
      this.reportProjectJSONSaveError(error);
      return saveLatestJSON();
    });
  }

  private startProjectJSONSave(): Promise<any> | void {
    const savePromise = this.saveValidProjectJSONString();
    if (savePromise) {
      this.saveInProgress = savePromise.finally(() => {
        this.saveInProgress = null;
      });
      return this.saveInProgress;
    }
  }

  private saveValidProjectJSONString(): Promise<any> | void {
    const projectJSONString = this.projectJSONString;
    try {
      const savePromise = this.saveProjectJSON(projectJSONString);
      this.notificationService.showJSONValidMessage();
      return this.updateSavedProjectJSONStringAfterSave(savePromise, projectJSONString);
    } catch (e) {
      this.isProjectJSONValid = false;
      this.notificationService.showJSONInvalidMessage();
    }
  }

  private updateSavedProjectJSONStringAfterSave(
    savePromise: Promise<any>,
    projectJSONString: string
  ): Promise<any> | void {
    if (savePromise !== null) {
      return savePromise.then((response) => {
        if (response != null && response.status !== 'error') {
          this.savedProjectJSONString = projectJSONString;
        }
      });
    }
  }

  protected hasUnsavedProjectJSONChanges(): boolean {
    return this.projectJSONString !== this.savedProjectJSONString;
  }

  async canDeactivate(): Promise<boolean> {
    this.updateProjectJSONStringFromEditor();
    if (this.isProjectJSONValid) {
      return true;
    }
    const dialogRef = this.dialog.open(DialogWithConfirmComponent, {
      data: {
        title: $localize`Invalid JSON`,
        content: $localize`The JSON is invalid. If you leave, your unsaved changes will be lost.`,
        cancelButtonText: $localize`Stay`,
        confirmButtonText: $localize`Leave`
      }
    });
    return (await firstValueFrom(dialogRef.afterClosed())) === true;
  }

  @HostListener('window:beforeunload', ['$event'])
  protected beforeUnload(event: BeforeUnloadEvent): void {
    this.updateProjectJSONStringFromEditor();
    if (!this.isProjectJSONValid) {
      event.preventDefault();
    }
  }

  private updateProjectJSONStringFromEditor(): void {
    const currentProjectJSONString = this.projectJSONEditor?.nativeElement.value;
    if (currentProjectJSONString != null && currentProjectJSONString !== this.projectJSONString) {
      this.projectJSONStringChanged(currentProjectJSONString);
    }
  }

  protected projectJSONStringFocusOut(event: FocusEvent): void {
    const editor = event.currentTarget;
    if (editor instanceof HTMLElement && event.relatedTarget instanceof Node) {
      if (editor.contains(event.relatedTarget)) {
        return;
      }
    }
    this.pendingJSONSave?.unsubscribe();
    this.saveProjectJSONStringAndReportError();
  }

  protected projectJSONStringEdited(projectJSONString: string): void {
    this.projectJSONStringChanged(projectJSONString);
    this.pendingJSONSave?.unsubscribe();
    this.pendingJSONSave = timer(1000).subscribe(() => this.saveProjectJSONStringAndReportError());
  }

  private saveProjectJSONStringAndReportError(): void {
    const savePromise = this.saveProjectJSONString();
    if (savePromise) {
      savePromise.catch((error) => this.reportProjectJSONSaveError(error));
    }
  }

  private reportProjectJSONSaveError(error: unknown): void {
    console.error('Failed to save unit JSON', error);
  }

  protected projectJSONStringChanged(projectJSONString: string): void {
    this.projectJSONString = projectJSONString;
    this.isProjectJSONValid = isValidJSONString(projectJSONString);
    this.notificationService.setIsJSONValidMessage(this.isProjectJSONValid);
  }

  protected undoProjectJSONStringChanges(): void {
    this.pendingJSONSave?.unsubscribe();
    this.projectJSONStringChanged(this.savedProjectJSONString);
    const savedProject = JSON.parse(this.savedProjectJSONString);
    this.projectService.setProject(savedProject);
    this.metadata = this.projectService.getProjectMetadata();
    this.navigationType = this.projectService.project.theme ?? 'default';
    if (this.saveInProgress != null) {
      this.saveProjectJSONStringAndReportError();
    }
  }

  private saveProjectJSON(projectJSONString: string): Promise<any> {
    const project = JSON.parse(projectJSONString);
    this.projectService.setProject(project);
    return this.projectService.checkPotentialStartNodeIdChangeThenSaveProject();
  }

  protected downloadProject(): void {
    window.location.href = `/api/project/export/${this.configService.getProjectId()}`;
  }

  protected setNavigationType(): void {
    this.projectService.project.theme = this.navigationType;
    this.projectService.saveProject();
  }
}
