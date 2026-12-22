import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { AuthorshipCoverage, DiscussionNetwork } from '../analysis/discussionNetwork';
import { isWholeDiscussion, TimeWindow, WHOLE_DISCUSSION } from '../analysis/timeWindow';
import { WholeNetworkMetrics } from '../metrics/wholeNetwork';

/**
 * How to read the network on screen, in plain words first and then, behind a disclosure, what the
 * current filters, units and direction leave out of it.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, MatIconModule],
  selector: 'network-reading-guide',
  styleUrls: ['./network-panels.scss', './network-reading-guide.component.scss'],
  templateUrl: './network-reading-guide.component.html'
})
export class NetworkReadingGuideComponent {
  readonly network = input.required<DiscussionNetwork>();
  /** The whole-network figures on screen, with direction ignored when the teacher chose so. */
  readonly whole = input<WholeNetworkMetrics>(null);
  readonly directed = input(true);
  readonly timeWindow = input<TimeWindow>(WHOLE_DISCUSSION);
  readonly activeOnly = input(false);
  readonly recordedAuthorsOnly = input(false);
  readonly sameNetwork = input<boolean>(null);
  /** The student network's authorship, reported beside the note that the two units are the same. */
  readonly studentAuthorship = input<AuthorshipCoverage>(null);
  readonly open = input(false);
  readonly idPrefix = input.required<string>();
  readonly close = output<void>();

  protected readonly wholeDiscussion = computed(() => isWholeDiscussion(this.timeWindow()));
}
