import { Component, Input } from '@angular/core';
import { MatCardModule } from '@angular/material/card';
import { ActivatedRoute, NavigationEnd, Router, RouterModule } from '@angular/router';
import { Subscription, filter } from 'rxjs';
import { NotifyAuthorService } from '../../services/notifyAuthorService';
import { ConcurrentAuthorsMessageComponent } from '../concurrent-authors-message/concurrent-authors-message.component';

@Component({
  imports: [ConcurrentAuthorsMessageComponent, MatCardModule, RouterModule],
  styleUrl: './project-authoring-parent.component.scss',
  templateUrl: './project-authoring-parent.component.html'
})
export class ProjectAuthoringParentComponent {
  @Input('unitId') protected projectId?: number;
  private subscriptions: Subscription = new Subscription();
  protected wrap: boolean = false;

  constructor(
    private notifyAuthorService: NotifyAuthorService,
    private route: ActivatedRoute,
    private router: Router
  ) {}

  ngOnInit(): void {
    this.projectId = Number(this.projectId);
    this.notifyAuthorService.editBegin(this.projectId);
    window.onbeforeunload = (event) => {
      this.notifyAuthorService.editEnd(this.projectId);
    };
    this.updateWrap();
    this.subscriptions.add(
      this.router.events
        .pipe(filter((event) => event instanceof NavigationEnd))
        .subscribe(() => this.updateWrap())
    );
  }

  private updateWrap(): void {
    let activeRoute = this.route;
    while (activeRoute.firstChild) {
      activeRoute = activeRoute.firstChild;
    }
    this.wrap = !activeRoute.snapshot.data['hideWrap'];
  }

  ngOnDestroy(): void {
    this.subscriptions.unsubscribe();
    this.notifyAuthorService.editEnd(this.projectId);
  }
}
