import { inject } from '@angular/core';
import { CanActivateChildFn, CanDeactivateFn } from '@angular/router';
import { ComponentJsonExitGuardService } from './component-json-exit-guard.service';

export const canActivateChildComponentJsonEditor: CanActivateChildFn = () =>
  inject(ComponentJsonExitGuardService).confirmNavigation();

export const canDeactivateComponentJsonEditor: CanDeactivateFn<unknown> = () =>
  inject(ComponentJsonExitGuardService).confirmNavigation();
