import { CdkTextareaAutosize } from '@angular/cdk/text-field';
import { Component } from '@angular/core';
import { FormsModule } from '@angular/forms';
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
import { JsonTabGuardDirective } from '../../../../app/authoring-tool/edit-component-json/json-tab-guard.directive';
import { JsonRevertButtonComponent } from '../../../../app/authoring-tool/edit-component-json/json-revert-button.component';

@Component({
  imports: [
    CdkTextareaAutosize,
    EditUnitTypeComponent,
    FormsModule,
    JsonTabGuardDirective,
    JsonRevertButtonComponent,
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
export class AdvancedProjectAuthoringComponent {
  protected isMyUnit: boolean;
  protected metadata: any;
  protected navigationType: 'default' | 'tab';
  protected projectJSONString: string;
  protected publishUnitUrl;
  private hasPendingChanges = false;

  constructor(
    private configService: ConfigService,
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
    this.publishUnitUrl = `${this.configService.getContextPath()}/contact?projectId=${this.configService.getProjectId()}&publish=true`;
    this.isMyUnit = this.metadata.authors.some(
      (author) => author.id === this.userService.getUserId()
    );
  }

  protected tabChanged(event: MatTabChangeEvent): void {
    if (event.index === 3) {
      this.showJSON();
    } else {
      this.hideJSON();
    }
  }

  ngOnDestroy(): void {
    if (this.hasPendingChanges && isValidJSONString(this.projectJSONString)) {
      this.saveProjectJSONString();
    }
    this.notificationService.clearJSONEditorValidity(this);
    this.hideJSON();
  }

  private showJSON(): void {
    if (isValidJSONString(this.projectJSONString)) {
      this.notificationService.setJSONEditorValidity(this, true);
      this.notificationService.showJSONValidMessage();
    } else {
      this.notificationService.setJSONEditorValidity(this, false);
      this.notificationService.showJSONInvalidMessage();
    }
  }

  private hideJSON(): void {
    this.notificationService.hideJSONValidMessage();
  }

  protected saveProjectJSONString(): void {
    this.showJSON();
    if (isValidJSONString(this.projectJSONString)) {
      this.saveProjectJSON(this.projectJSONString);
      this.hasPendingChanges = false;
    }
  }

  protected jsonTextChanged(text: string): void {
    this.hasPendingChanges = true;
    this.notificationService.setJSONEditorValidity(this, isValidJSONString(text));
  }

  protected onReverted(project: any): void {
    this.hasPendingChanges = false;
    this.metadata = this.projectService.getProjectMetadata();
    this.navigationType = project.theme ?? 'default';
    this.projectJSONString = JSON.stringify(project, null, 4);
    this.showJSON();
  }

  private saveProjectJSON(projectJSONString: string): void {
    const project = JSON.parse(projectJSONString);
    this.projectService.setProject(project);
    this.projectService.checkPotentialStartNodeIdChangeThenSaveProject();
  }

  protected downloadProject(): void {
    window.location.href = `/api/project/export/${this.configService.getProjectId()}`;
  }

  protected setNavigationType(): void {
    this.projectService.project.theme = this.navigationType;
    this.projectService.saveProject();
  }
}
