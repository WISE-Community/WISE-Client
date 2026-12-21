import { TeacherProjectService } from '../../../../services/teacherProjectService';
import { NotificationService } from '../../../../services/notificationService';
import { Component, EventEmitter, Input, OnInit, Output } from '@angular/core';
import { Subject, Subscription } from 'rxjs';
import { debounceTime, distinctUntilChanged } from 'rxjs/operators';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { CdkTextareaAutosize } from '@angular/cdk/text-field';
import { MatIconModule } from '@angular/material/icon';
import { isValidJSONString } from '../../../../common/string/string';

@Component({
  imports: [
    CdkTextareaAutosize,
    FormsModule,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule
  ],
  selector: 'node-advanced-json-authoring',
  template: `<div class="mb-2">
      <button
        mat-button
        class="mb-2"
        [disabled]="!hasUnsavedNodeJSONChanges()"
        (click)="undoNodeJSONChanges()"
      >
        <mat-icon>undo</mat-icon>
        <span i18n>Undo Changes</span>
      </button>
    </div>
    <div class="mb-2">
      <mat-icon color="warn" class="align-bottom">warning</mat-icon>
      <span i18n class="warn">
        Editing the JSON directly is generally not recommended, as errors can break the unit. If you
        need assistance, please contact WISE staff.
      </span>
    </div>
    <mat-form-field class="w-full" appearance="outline">
      <mat-label i18n>Edit Step JSON</mat-label>
      <textarea
        class="mat-body-2"
        matInput
        cdkTextareaAutosize
        [ngModel]="nodeContentJSONString"
        (ngModelChange)="nodeContentJSONStringChanged($event)"
      ></textarea>
    </mat-form-field>`
})
export class NodeAdvancedJsonAuthoringComponent implements OnInit {
  @Input() node: any;
  @Output() jsonValidityChanged: EventEmitter<boolean> = new EventEmitter<boolean>();
  protected nodeContentJSONString: string;
  protected savedNodeContentJSONString: string;
  protected nodeContentChanged: Subject<string> = new Subject<string>();
  protected nodeContentChangedSubscription: Subscription;
  protected isNodeJSONValid: boolean = true;

  constructor(
    private notificationService: NotificationService,
    private projectService: TeacherProjectService
  ) {}

  ngOnInit(): void {
    this.nodeContentJSONString = JSON.stringify(this.node, null, 4);
    this.savedNodeContentJSONString = this.nodeContentJSONString;
    this.isNodeJSONValid = isValidJSONString(this.nodeContentJSONString);
    this.notificationService.showJSONValidMessage();
    this.nodeContentChangedSubscription = this.nodeContentChanged
      .pipe(debounceTime(1000), distinctUntilChanged())
      .subscribe((newText) => this.validateAndSaveJSON(newText));
    this.jsonValidityChanged.emit(this.isNodeJSONValid);
  }

  validateAndSaveJSON(newText: string): void {
    if (newText !== this.nodeContentJSONString) {
      return;
    }
    if (!this.isNodeJSONValid || !isValidJSONString(newText)) {
      this.notificationService.showJSONInvalidMessage();
      return;
    }
    this.saveJSON(newText);
  }

  ngOnDestroy(): void {
    this.nodeContentChangedSubscription.unsubscribe();
  }

  protected nodeContentJSONStringChanged(newText: string): void {
    this.nodeContentJSONString = newText;
    this.isNodeJSONValid = isValidJSONString(newText);
    this.jsonValidityChanged.emit(this.isNodeJSONValid);
    this.nodeContentChanged.next(newText);
  }

  protected hasUnsavedNodeJSONChanges(): boolean {
    return this.nodeContentJSONString !== this.savedNodeContentJSONString;
  }

  protected undoNodeJSONChanges(): void {
    this.nodeContentJSONString = this.savedNodeContentJSONString;
    this.isNodeJSONValid = isValidJSONString(this.nodeContentJSONString);
    this.jsonValidityChanged.emit(this.isNodeJSONValid);
    this.notificationService.showJSONValidMessage();
    this.node = JSON.parse(this.savedNodeContentJSONString);
    this.projectService.setNode(this.node.id, this.node);
  }

  protected saveJSON(jsonString: string): Promise<any> | void {
    try {
      const updatedNode = JSON.parse(jsonString);
      this.node = updatedNode;
      this.projectService.setNode(this.node.id, updatedNode);
      const savePromise = this.projectService.saveProject();
      this.notificationService.showJSONValidMessage();
      return savePromise.then((response) => {
        if (response != null && response.status !== 'error') {
          this.savedNodeContentJSONString = jsonString;
        }
        this.projectService.refreshProject();
      });
    } catch (e) {
      this.notificationService.showJSONInvalidMessage();
    }
  }
}
