import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { DecimalPipe, NgTemplateOutlet, PercentPipe } from '@angular/common';
import { Component, computed, input } from '@angular/core';
import { NetworkUnit } from '../analysis/discussionNetwork';
import { WholeNetworkMetrics } from '../metrics/wholeNetwork';
import { TapTooltipDirective } from './tap-tooltip.directive';

/** Below this many nodes the summary warns that its figures are only indicative. */
export const SMALL_NETWORK = 10;

/**
 * The five whole-network figures a teacher sees above the drawing, each with a plain sentence, and
 * always beside how many replies they rest on: a missing tie can come from a hidden post, a reply
 * whose answered post cannot be found or unknown authors, not only from a student taking no part.
 */
@Component({
  imports: [
    TapTooltipDirective,
    DecimalPipe,
    MatIconModule,
    MatTooltipModule,
    NgTemplateOutlet,
    PercentPipe
  ],
  selector: 'network-summary',
  styleUrl: './network-summary.component.scss',
  templateUrl: './network-summary.component.html'
})
export class NetworkSummaryComponent {
  readonly metrics = input.required<WholeNetworkMetrics>();
  readonly unit = input.required<NetworkUnit>();
  readonly counted = input.required<number>();
  readonly replies = input.required<number>();

  protected readonly threshold = SMALL_NETWORK;
  protected readonly small = computed(() => this.metrics().nodes < SMALL_NETWORK);
}
