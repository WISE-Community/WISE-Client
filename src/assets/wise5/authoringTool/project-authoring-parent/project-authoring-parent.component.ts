import { Component, Input } from '@angular/core';
import { NotificationService } from '../../services/notificationService';
import { RouterModule } from '@angular/router';
import { NotifyAuthorService } from '../../services/notifyAuthorService';
import { ConcurrentAuthorsMessageComponent } from '../concurrent-authors-message/concurrent-authors-message.component';

@Component({
  imports: [ConcurrentAuthorsMessageComponent, RouterModule],
  styleUrl: './project-authoring-parent.component.scss',
  templateUrl: './project-authoring-parent.component.html'
})
export class ProjectAuthoringParentComponent {
  @Input('unitId') protected projectId?: number;

  constructor(
    private notifyAuthorService: NotifyAuthorService,
    private notificationService: NotificationService
  ) {}

  ngOnInit(): void {
    this.projectId = Number(this.projectId);
    this.notifyAuthorService.editBegin(this.projectId);
    window.onbeforeunload = (event) => {
      this.notifyAuthorService.editEnd(this.projectId);
      if (this.notificationService.hasInvalidJSONEditors()) {
        event.preventDefault();
        event.returnValue = '';
      }
    };
  }

  ngOnDestroy(): void {
    this.notifyAuthorService.editEnd(this.projectId);
  }
}
