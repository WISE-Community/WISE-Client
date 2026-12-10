import { Component, ElementRef, HostListener, Input, ViewChild } from '@angular/core';
import { Subject, Subscription } from 'rxjs';
import { debounceTime, distinctUntilChanged } from 'rxjs/operators';
import { NotificationService } from '../../../assets/wise5/services/notificationService';
import { TeacherProjectService } from '../../../assets/wise5/services/teacherProjectService';
import { Component as WISEComponent } from '../../../assets/wise5/common/Component';
import { FormsModule } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { CdkTextareaAutosize } from '@angular/cdk/text-field';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatButtonModule } from '@angular/material/button';
import { isValidJSONString } from '../../../assets/wise5/common/string/string';
import { ComponentJsonValidationDirective } from './component-json-validation.directive';
import { ComponentJsonExitGuardService } from './component-json-exit-guard.service';

@Component({
  imports: [
    CdkTextareaAutosize,
    FormsModule,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatTooltipModule
  ],
  selector: 'edit-component-json',
  styles: ['.mat-icon { margin: 0px; }'],
  templateUrl: 'edit-component-json.component.html'
})
export class EditComponentJsonComponent {
  @Input() component: WISEComponent;
  @ViewChild('componentJSONEditor') private componentJSONEditor: ElementRef<HTMLTextAreaElement>;
  protected componentContentJSONString: string;
  protected jsonChangedSubject: Subject<string> = new Subject<string>();
  private subscriptions: Subscription = new Subscription();
  private isJSONValid: boolean = true;

  constructor(
    private notificationService: NotificationService,
    private projectService: TeacherProjectService,
    private componentJsonValidation: ComponentJsonValidationDirective,
    private componentJsonExitGuard: ComponentJsonExitGuardService
  ) {}

  ngOnInit(): void {
    this.componentContentJSONString = JSON.stringify(this.component.content, null, 4);
    this.updateJSON(this.componentContentJSONString);
    this.subscriptions.add(
      this.jsonChangedSubject
        .pipe(debounceTime(1000), distinctUntilChanged())
        .subscribe((newText) => {
          this.componentContentJSONString = newText;
          if (isValidJSONString(newText)) {
            this.saveChanges();
          } else {
            this.notificationService.showJSONInvalidMessage();
          }
        })
    );
  }

  ngOnDestroy(): void {
    this.subscriptions.unsubscribe();
    this.componentJsonExitGuard.clearDraft();
  }

  @HostListener('window:beforeunload', ['$event'])
  protected beforeUnload(event: BeforeUnloadEvent): void {
    const currentJSON =
      this.componentJSONEditor?.nativeElement.value ?? this.componentContentJSONString;
    if (!isValidJSONString(currentJSON)) {
      event.preventDefault();
    }
  }

  protected updateJSON(newText: string): void {
    this.componentContentJSONString = newText;
    this.isJSONValid = isValidJSONString(newText);
    this.componentJsonValidation.setJSONValid(this.isJSONValid);
    this.componentJsonExitGuard.updateDraft(newText);
    this.jsonChangedSubject.next(newText);
  }

  private saveChanges(): void {
    if (!this.isJSONValid || !isValidJSONString(this.componentContentJSONString)) {
      this.notificationService.showJSONInvalidMessage();
      return;
    }

    try {
      this.projectService
        .getNode(this.component.nodeId)
        .replaceComponent(this.component.id, JSON.parse(this.componentContentJSONString));
      this.projectService.saveProject();
      this.notificationService.showJSONValidMessage();
    } catch (e) {
      this.notificationService.showJSONInvalidMessage();
    }
  }
}
