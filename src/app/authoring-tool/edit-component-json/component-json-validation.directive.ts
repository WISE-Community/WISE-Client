import {
  AfterContentInit,
  ContentChildren,
  DestroyRef,
  Directive,
  inject,
  QueryList
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatTab } from '@angular/material/tabs';
import { JsonInvalidTabsTooltipDirective } from './json-invalid-tabs-tooltip.directive';

@Directive({
  selector: 'mat-tab-group',
  hostDirectives: [JsonInvalidTabsTooltipDirective]
})
export class ComponentJsonValidationDirective implements AfterContentInit {
  private readonly destroyRef = inject(DestroyRef);
  @ContentChildren(MatTab) private tabs: QueryList<MatTab>;
  private originalDisabledStates = new Map<MatTab, boolean>();
  private isJSONValid: boolean = true;
  private tabsInitialized: boolean = false;

  constructor(private tooltip: JsonInvalidTabsTooltipDirective) {}

  ngAfterContentInit(): void {
    this.tabs.forEach((tab) => this.originalDisabledStates.set(tab, tab.disabled));
    this.tabsInitialized = true;
    this.tabs.changes
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        this.tabs.forEach((tab) => {
          if (!this.originalDisabledStates.has(tab)) {
            this.originalDisabledStates.set(tab, tab.disabled);
          }
        });
        this.updateTabStates();
      });
    this.updateTabStates();
  }

  setJSONValid(isValid: boolean): void {
    this.isJSONValid = isValid;
    this.tooltip.jsonInvalidTabsTooltip = !isValid;
    this.updateTabStates();
  }

  private updateTabStates(): void {
    if (!this.tabsInitialized) {
      return;
    }

    this.tabs.forEach((tab, index) => {
      const originalDisabledState = this.originalDisabledStates.get(tab) ?? false;
      tab.disabled = originalDisabledState || (!this.isJSONValid && index !== this.tabs.length - 1);
    });
  }
}
