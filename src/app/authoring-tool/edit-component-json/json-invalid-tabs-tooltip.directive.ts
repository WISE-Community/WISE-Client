import { AfterViewChecked, Directive, ElementRef, Input, Renderer2 } from '@angular/core';

@Directive({
  selector: 'mat-tab-group[jsonInvalidTabsTooltip]'
})
export class JsonInvalidTabsTooltipDirective implements AfterViewChecked {
  @Input() jsonInvalidTabsTooltip = false;

  constructor(
    private element: ElementRef<HTMLElement>,
    private renderer: Renderer2
  ) {}

  ngAfterViewChecked(): void {
    const labels = this.element.nativeElement.querySelectorAll(
      ':scope > mat-tab-header [role="tab"]'
    );
    labels.forEach((label, index) => this.setTooltipForJsonErrors(index, labels, label));
  }

  private setTooltipForJsonErrors(index: number, labels: NodeListOf<Element>, label: Element) {
    if (this.jsonInvalidTabsTooltip && index < labels.length - 1) {
      this.renderer.setAttribute(
        label,
        'title',
        $localize`Fix JSON errors before changing other settings`
      );
      this.renderer.addClass(label, 'json-invalid-tab');
    } else {
      this.renderer.removeAttribute(label, 'title');
      this.renderer.removeClass(label, 'json-invalid-tab');
    }
  }
}
