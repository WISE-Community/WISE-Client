import { Component, HostListener, Inject, OnDestroy, OnInit } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { TeacherProjectService } from '../../../../services/teacherProjectService';
import {
  MAT_DIALOG_DATA,
  MatDialog,
  MatDialogModule,
  MatDialogRef
} from '@angular/material/dialog';
import { MatDivider } from '@angular/material/divider';
import { firstValueFrom, Subscription } from 'rxjs';
import { NodeAdvancedGeneralAuthoringComponent } from '../general/node-advanced-general-authoring.component';
import { MatTabsModule } from '@angular/material/tabs';
import { EditNodeRubricComponent } from '../../editRubric/edit-node-rubric.component';
import { NodeAdvancedConstraintAuthoringComponent } from '../constraint/node-advanced-constraint-authoring.component';
import { NodeAdvancedPathAuthoringComponent } from '../path/node-advanced-path-authoring.component';
import { NodeAdvancedJsonAuthoringComponent } from '../json/node-advanced-json-authoring.component';
import { JsonInvalidTabsTooltipDirective } from '../../../../../../app/authoring-tool/edit-component-json/json-invalid-tabs-tooltip.directive';
import { DialogWithConfirmComponent } from '../../../../directives/dialog-with-confirm/dialog-with-confirm.component';
import { NotificationService } from '../../../../services/notificationService';

@Component({
  imports: [
    EditNodeRubricComponent,
    JsonInvalidTabsTooltipDirective,
    MatButtonModule,
    MatDialogModule,
    MatDivider,
    MatIconModule,
    MatTabsModule,
    MatTooltipModule,
    NodeAdvancedConstraintAuthoringComponent,
    NodeAdvancedGeneralAuthoringComponent,
    NodeAdvancedJsonAuthoringComponent,
    NodeAdvancedPathAuthoringComponent
  ],
  styleUrl: './node-advanced-authoring.component.scss',
  templateUrl: './node-advanced-authoring.component.html'
})
export class NodeAdvancedAuthoringComponent implements OnDestroy, OnInit {
  protected isStepNode: boolean;
  protected isNodeJSONValid: boolean = true;
  protected node: any;
  private subscriptions = new Subscription();
  private pendingLeaveConfirmation: Promise<boolean> | null = null;

  constructor(
    @Inject(MAT_DIALOG_DATA) public nodeId: string,
    private projectService: TeacherProjectService,
    private dialog: MatDialog,
    private dialogRef: MatDialogRef<NodeAdvancedAuthoringComponent>,
    private notificationService: NotificationService
  ) {}

  ngOnInit(): void {
    this.node = this.projectService.getNodeById(this.nodeId);
    this.isStepNode = this.node.type === 'node';
    this.subscriptions.add(this.dialogRef.backdropClick().subscribe(() => this.close()));
    this.subscriptions.add(
      this.dialogRef.keydownEvents().subscribe((event) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          this.close();
        }
      })
    );
  }

  ngOnDestroy(): void {
    this.subscriptions.unsubscribe();
    this.notificationService.hideJSONValidMessage();
  }

  protected updateNodeJSONValidity(isValid: boolean): void {
    this.isNodeJSONValid = isValid;
  }

  protected close(): Promise<boolean> {
    return this.canDeactivate();
  }

  async canDeactivate(): Promise<boolean> {
    if (this.isNodeJSONValid) {
      this.dialogRef.close();
      return true;
    }
    if (this.pendingLeaveConfirmation != null) {
      return this.pendingLeaveConfirmation;
    }

    this.pendingLeaveConfirmation = this.confirmLeavingInvalidJSON().finally(() => {
      this.pendingLeaveConfirmation = null;
    });
    return this.pendingLeaveConfirmation;
  }

  @HostListener('window:beforeunload', ['$event'])
  protected beforeUnload(event: BeforeUnloadEvent): void {
    if (!this.isNodeJSONValid) {
      event.preventDefault();
    }
  }

  private async confirmLeavingInvalidJSON(): Promise<boolean> {
    const confirmationDialog = this.dialog.open(DialogWithConfirmComponent, {
      data: {
        title: $localize`Invalid JSON`,
        content: $localize`The JSON is invalid. If you leave, your unsaved changes will be lost.`,
        cancelButtonText: $localize`Stay`,
        confirmButtonText: $localize`Leave`
      }
    });
    const shouldLeave = (await firstValueFrom(confirmationDialog.afterClosed())) === true;
    if (shouldLeave) {
      this.dialogRef.close();
    }
    return shouldLeave;
  }
}
