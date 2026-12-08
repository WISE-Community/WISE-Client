import { Component, EventEmitter, Input, OnDestroy, Output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { Subscription, map } from 'rxjs';
import { TeacherProjectService } from '../../../assets/wise5/services/teacherProjectService';

@Component({
  imports: [MatButtonModule],
  selector: 'json-revert-button',
  template: `
    <button mat-stroked-button type="button" (click)="revert()" i18n>Undo Changes</button>
  `
})
export class JsonRevertButtonComponent implements OnDestroy {
  @Input() nodeId?: string;
  @Input() componentId?: string;
  @Output() reverted = new EventEmitter<any>();
  private subscriptions = new Subscription();

  constructor(private projectService: TeacherProjectService) {}

  protected revert(): void {
    this.subscriptions.add(
      this.projectService
        .retrieveProject()
        .pipe(map((project) => this.getSavedContent(project)))
        .subscribe({
          next: (content) => this.reverted.emit(content),
          error: (error) => this.handleReloadError(error)
        })
    );
  }

  private getSavedContent(project: any): any {
    if (this.nodeId == null) {
      return project;
    }
    const node = this.projectService.getNodeById(this.nodeId, project);
    const content =
      this.componentId == null
        ? node
        : node?.components?.find((component) => component.id === this.componentId);
    if (content == null) {
      throw new Error('Saved JSON not found');
    }
    return content;
  }

  private handleReloadError(error: unknown): void {
    console.error('Could not reload saved JSON', error);
    alert($localize`Could not reload the saved JSON. Please try again.`);
  }

  ngOnDestroy(): void {
    this.subscriptions.unsubscribe();
  }
}
