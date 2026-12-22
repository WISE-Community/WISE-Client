import { Directive, inject } from '@angular/core';
import { MatTooltip } from '@angular/material/tooltip';

/** A tap does not open a tooltip on touch screens; only a long press does. */
@Directive({
  selector: '[matTooltip][tapTooltip]',
  host: { '(click)': 'tooltip.show()' }
})
export class TapTooltipDirective {
  protected readonly tooltip = inject(MatTooltip);
}
