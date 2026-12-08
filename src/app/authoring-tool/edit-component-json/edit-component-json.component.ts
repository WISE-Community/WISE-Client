import { Component, Input, Optional } from '@angular/core';
import { Subject, Subscription } from 'rxjs';
import { debounceTime, filter } from 'rxjs/operators';
import { NotificationService } from '../../../assets/wise5/services/notificationService';
import { TeacherProjectService } from '../../../assets/wise5/services/teacherProjectService';
import { Component as WISEComponent } from '../../../assets/wise5/common/Component';
import { isValidJSONString } from '../../../assets/wise5/common/string/string';
import { FormsModule } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { CdkTextareaAutosize } from '@angular/cdk/text-field';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatButtonModule } from '@angular/material/button';
import { JsonRevertButtonComponent } from './json-revert-button.component';
import { JsonTabGuardDirective } from './json-tab-guard.directive';

@Component({
  imports: [
    CdkTextareaAutosize,
    FormsModule,
    JsonRevertButtonComponent,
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
  private editorKey: object;
  protected componentContentJSONString: string;
  protected jsonChanged: Subject<string> = new Subject<string>();
  private hasPendingChanges = false;
  private subscriptions: Subscription = new Subscription();

  constructor(
    private notificationService: NotificationService,
    private projectService: TeacherProjectService,
    @Optional() private tabGuard: JsonTabGuardDirective = null
  ) {}

  ngOnInit(): void {
    this.editorKey = this.component.content;
    this.tabGuard?.registerEditor(this.editorKey);
    this.componentContentJSONString = JSON.stringify(this.component.content, null, 4);
    const isJSONValid = isValidJSONString(this.componentContentJSONString);
    this.notificationService.setJSONEditorValidity(this.editorKey, isJSONValid);
    if (isJSONValid) {
      this.notificationService.showJSONValidMessage();
    } else {
      this.notificationService.showJSONInvalidMessage();
    }
    this.subscriptions.add(
      this.jsonChanged
        .pipe(debounceTime(1000), filter(() => this.hasPendingChanges))
        .subscribe((newText) => {
          this.hasPendingChanges = false;
          this.componentContentJSONString = newText;
          this.saveChanges();
        })
    );
  }

  ngOnDestroy(): void {
    if (this.hasPendingChanges && isValidJSONString(this.componentContentJSONString)) {
      this.saveChanges();
    }
    this.notificationService.clearJSONEditorValidity(this.editorKey);
    this.tabGuard?.unregisterEditor(this.editorKey);
    this.subscriptions.unsubscribe();
  }

  protected onReverted(content: WISEComponent['content']): void {
    this.hasPendingChanges = false;
    this.projectService.getNode(this.component.nodeId).replaceComponent(this.component.id, content);
    this.componentContentJSONString = JSON.stringify(content, null, 4);
    this.notificationService.setJSONEditorValidity(this.editorKey, true);
    this.notificationService.showJSONValidMessage();
  }

  protected jsonTextChanged(text: string): void {
    this.hasPendingChanges = true;
    this.notificationService.setJSONEditorValidity(this.editorKey, isValidJSONString(text));
    this.jsonChanged.next(text);
  }

  private saveChanges(): void {
    try {
      this.projectService
        .getNode(this.component.nodeId)
        .replaceComponent(this.component.id, JSON.parse(this.componentContentJSONString));
      this.projectService.saveProject();
      this.notificationService.setJSONEditorValidity(this.editorKey, true);
      this.notificationService.showJSONValidMessage();
    } catch (e) {
      this.notificationService.setJSONEditorValidity(this.editorKey, false);
      this.notificationService.showJSONInvalidMessage();
    }
  }
}
