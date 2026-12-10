import {
  ApplicationRef,
  Component,
  ComponentRef,
  createComponent,
  ElementRef,
  EnvironmentInjector,
  Inject,
  Input,
  OnDestroy,
  OnInit,
  Optional,
  ViewChild,
  ViewEncapsulation
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { Component as WISEComponent } from '../../../assets/wise5/common/Component';
import { components } from '../../../assets/wise5/components/Components';
import { ComponentJsonExitGuardService } from '../edit-component-json/component-json-exit-guard.service';
import { Subscription } from 'rxjs';
import { NotificationService } from '../../../assets/wise5/services/notificationService';

@Component({
  encapsulation: ViewEncapsulation.None,
  imports: [MatDialogModule, MatButtonModule],
  selector: 'edit-component-advanced',
  styles: [
    `
      .edit-component-advanced {
        --mat-tab-divider-color: var(--mat-divider-color);
        --mat-tab-divider-height: 1px;
        height: 100%;
        > .mat-mdc-tab-group {
          height: 100%;
          .mat-mdc-tab-body-wrapper {
            height: 100%;
          }
          .mat-mdc-tab-body-content {
            padding: 16px;
          }
          .mat-mdc-tab-header {
            position: sticky;
            top: 0;
            z-index: 2;
            background-color: white;
          }
        }
      }
    `
  ],
  template: `
    <div class="edit-component-advanced" #component></div>
    @if (manageDialogExit) {
      <mat-dialog-actions align="end">
        <button class="enable-in-translation" mat-button (click)="requestClose()" i18n>
          Close
        </button>
      </mat-dialog-actions>
    }
  `
})
export class EditComponentAdvancedComponent implements OnInit, OnDestroy {
  @Input() component: WISEComponent;
  @Input() manageDialogExit: boolean = true;
  @ViewChild('component') private componentElementRef: ElementRef;
  private componentRef: ComponentRef<WISEComponent>;
  private dialogExitSubscription: Subscription;

  constructor(
    private applicationRef: ApplicationRef,
    private injector: EnvironmentInjector,
    private componentJsonExitGuard: ComponentJsonExitGuardService,
    @Optional() private dialogRef: MatDialogRef<EditComponentAdvancedComponent>,
    @Optional() @Inject(MAT_DIALOG_DATA) private data: { component?: WISEComponent },
    private notificationService: NotificationService
  ) {}

  ngOnInit(): void {
    this.component ??= this.data?.component;
    if (this.manageDialogExit && this.dialogRef) {
      this.dialogExitSubscription = this.componentJsonExitGuard.watchDialogDismissal(
        this.dialogRef
      );
    }
  }

  ngAfterViewInit(): void {
    this.componentRef = createComponent(components[this.component.content.type].authoringAdvanced, {
      hostElement: this.componentElementRef.nativeElement,
      environmentInjector: this.injector
    });
    Object.assign(this.componentRef.instance, {
      nodeId: this.component.nodeId,
      componentId: this.component.id
    });
    this.applicationRef.attachView(this.componentRef.hostView);
  }

  ngOnDestroy(): void {
    this.dialogExitSubscription?.unsubscribe();
    this.notificationService.hideJSONValidMessage();
  }

  protected requestClose(): void {
    if (this.dialogRef) {
      this.componentJsonExitGuard.requestClose(this.dialogRef);
    }
  }
}
