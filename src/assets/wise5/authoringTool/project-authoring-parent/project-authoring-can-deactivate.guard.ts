import { Injectable } from '@angular/core';
import { ActivatedRouteSnapshot, CanDeactivate } from '@angular/router';
import { NotificationService } from '../../services/notificationService';

@Injectable()
export class ProjectAuthoringCanDeactivateGuard implements CanDeactivate<unknown> {
  constructor(private notificationService: NotificationService) {}

  canDeactivate(_component?: unknown, route?: ActivatedRouteSnapshot): boolean {
    if (
      route?.firstChild?.routeConfig?.canDeactivate?.includes(ProjectAuthoringCanDeactivateGuard)
    ) {
      return true;
    }
    return (
      !this.notificationService.hasInvalidJSONEditors() ||
      this.notificationService.confirmLeavingInvalidJSON()
    );
  }
}
