import {
  AfterViewChecked,
  ContentChildren,
  Directive,
  DoCheck,
  ElementRef,
  Input,
  QueryList,
  Renderer2
} from '@angular/core';
import { MatTab, MatTabGroup } from '@angular/material/tabs';
import { NotificationService } from '../../../assets/wise5/services/notificationService';

@Directive({
  selector: 'mat-tab-group'
})
export class JsonTabGuardDirective implements DoCheck, AfterViewChecked {
  @Input() wiseJsonEditorKey: object;
  @ContentChildren(MatTab, { descendants: true }) private tabs: QueryList<MatTab>;
  private disabledTabs = new Set<MatTab>();
  private readonly message = $localize`The JSON is invalid. Fix the errors or revert to the last saved version before changing other settings.`;

  constructor(
    private element: ElementRef<HTMLElement>,
    private renderer: Renderer2,
    private tabGroup: MatTabGroup,
    private notificationService: NotificationService
  ) {}

  ngDoCheck(): void {
    if (!this.tabs) return;
    const invalid = this.isJSONInvalid();
    this.tabs.forEach((tab, index) => this.updateTabDisabledState(tab, index, invalid));
  }

  private isJSONInvalid(): boolean {
    return (
      this.wiseJsonEditorKey != null &&
      this.notificationService.isJSONEditorInvalid(this.wiseJsonEditorKey)
    );
  }

  private updateTabDisabledState(tab: MatTab, index: number, invalid: boolean): void {
    if (invalid && index !== this.tabGroup.selectedIndex) {
      if (!tab.disabled) {
        tab.disabled = true;
        this.disabledTabs.add(tab);
      }
    } else if (this.disabledTabs.delete(tab)) {
      tab.disabled = false;
    }
  }

  ngAfterViewChecked(): void {
    this.updateTabLabels();
  }

  private updateTabLabels(): void {
    const header = this.element.nativeElement.querySelector('mat-tab-header');
    const labels = header?.querySelectorAll<HTMLElement>('[role="tab"]');
    this.tabs?.forEach((tab, index) => {
      const label = labels?.[index];
      if (!label) return;
      this.updateTabLabel(tab, label);
    });
  }

  private updateTabLabel(tab: MatTab, label: HTMLElement): void {
    if (this.disabledTabs.has(tab)) {
      this.renderer.setAttribute(label, 'title', this.message);
      this.renderer.setStyle(label, 'pointer-events', 'auto');
    } else {
      this.renderer.removeAttribute(label, 'title');
      this.renderer.removeStyle(label, 'pointer-events');
    }
  }

  registerEditor(editorKey: object): void {
    this.wiseJsonEditorKey = editorKey;
  }

  unregisterEditor(editorKey: object): void {
    if (this.wiseJsonEditorKey === editorKey) {
      this.wiseJsonEditorKey = null;
    }
  }
}
