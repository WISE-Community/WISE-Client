import { TeacherProjectService } from '../../../../services/teacherProjectService';
import { NotificationService } from '../../../../services/notificationService';
import { Component, Input, OnInit } from '@angular/core';
import { Subject, Subscription } from 'rxjs';
import { debounceTime, filter } from 'rxjs/operators';
import { FormsModule } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { CdkTextareaAutosize } from '@angular/cdk/text-field';
import { MatIconModule } from '@angular/material/icon';
import { isValidJSONString } from '../../../../common/string/string';
import { JsonRevertButtonComponent } from '../../../../../../app/authoring-tool/edit-component-json/json-revert-button.component';

@Component({
  imports: [
    CdkTextareaAutosize,
    FormsModule,
    JsonRevertButtonComponent,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule
  ],
  selector: 'node-advanced-json-authoring',
  template: `<div class="mb-2">
      <mat-icon color="warn" class="align-bottom">warning</mat-icon>
      <span i18n class="warn">
        Editing the JSON directly is generally not recommended, as errors can break the unit. If you
        need assistance, please contact WISE staff.
      </span>
    </div>
    <json-revert-button [nodeId]="node.id" (reverted)="onReverted($event)" />
    <mat-form-field class="w-full mt-2" appearance="outline">
      <mat-label i18n>Edit Step JSON</mat-label>
      <textarea
        class="mat-body-2"
        matInput
        cdkTextareaAutosize
        [(ngModel)]="nodeContentJSONString"
        (ngModelChange)="jsonTextChanged($event)"
      ></textarea>
    </mat-form-field>`
})
export class NodeAdvancedJsonAuthoringComponent implements OnInit {
  @Input() node: any;
  private editorKey: object;
  protected nodeContentJSONString: string;
  protected nodeContentChanged: Subject<string> = new Subject<string>();
  private hasPendingChanges = false;
  private subscriptions = new Subscription();

  constructor(
    private notificationService: NotificationService,
    private projectService: TeacherProjectService
  ) {}

  ngOnInit(): void {
    this.editorKey = this.node;
    this.nodeContentJSONString = JSON.stringify(this.node, null, 4);
    const isJSONValid = isValidJSONString(this.nodeContentJSONString);
    this.notificationService.setJSONEditorValidity(this.editorKey, isJSONValid);
    if (isJSONValid) {
      this.notificationService.showJSONValidMessage();
    } else {
      this.notificationService.showJSONInvalidMessage();
    }
    this.subscriptions.add(
      this.nodeContentChanged
        .pipe(debounceTime(1000), filter(() => this.hasPendingChanges))
        .subscribe((newText) => {
          this.hasPendingChanges = false;
          this.nodeContentJSONString = newText;
          this.saveJSON();
        })
    );
  }

  ngOnDestroy(): void {
    if (this.hasPendingChanges && isValidJSONString(this.nodeContentJSONString)) {
      this.saveJSON();
    }
    this.notificationService.clearJSONEditorValidity(this.editorKey);
    this.subscriptions.unsubscribe();
  }

  protected onReverted(node: any): void {
    this.hasPendingChanges = false;
    this.projectService.setNode(this.node.id, node);
    delete this.projectService.nodes[this.node.id];
    this.node = node;
    this.nodeContentJSONString = JSON.stringify(node, null, 4);
    this.notificationService.setJSONEditorValidity(this.editorKey, true);
    this.notificationService.showJSONValidMessage();
  }

  protected jsonTextChanged(text: string): void {
    this.hasPendingChanges = true;
    this.notificationService.setJSONEditorValidity(this.editorKey, isValidJSONString(text));
    this.nodeContentChanged.next(text);
  }

  protected saveJSON(): void {
    try {
      const updatedNode = JSON.parse(this.nodeContentJSONString);
      this.node = updatedNode;
      this.projectService.setNode(this.node.id, updatedNode);
      this.projectService.saveProject().then(() => {
        this.projectService.refreshProject();
      });
      this.notificationService.setJSONEditorValidity(this.editorKey, true);
      this.notificationService.showJSONValidMessage();
    } catch (e) {
      this.notificationService.setJSONEditorValidity(this.editorKey, false);
      this.notificationService.showJSONInvalidMessage();
    }
  }
}
