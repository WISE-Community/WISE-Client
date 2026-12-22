import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  model,
  output,
  signal
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { ProjectService } from '../../../services/projectService';
import { isWholeDiscussion, TimeWindow, WHOLE_DISCUSSION } from '../analysis/timeWindow';
import { DiscussionOption, listDiscussions, toLocalInput } from './networkView';

/**
 * The filters of a network view: hidden posts, inferred authors, other Discussions to combine, and
 * a time range. The panel stays in the page while closed, so the filters still apply.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, MatCheckboxModule],
  selector: 'network-filters',
  styleUrls: ['./network-panels.scss', './network-filters.component.scss'],
  templateUrl: './network-filters.component.html'
})
export class NetworkFiltersComponent {
  readonly open = input(false);
  readonly idPrefix = input.required<string>();
  readonly nodeId = input.required<string>();
  readonly componentId = input.required<string>();
  /** Some authors were inferred, so leaving them out would change the student network. */
  readonly offerRecordedOnly = input(false);
  /** Posts with no save time, which a time range leaves out. */
  readonly untimed = input(0);
  readonly excludeHidden = model(false);
  /** A sensitivity check: the student network with only the authors the students chose. */
  readonly recordedAuthorsOnly = model(false);
  /** With a time range, the denominators over the teams or students active in it. */
  readonly activeOnly = model(false);
  /** Other Discussions combined with this one, in the order the unit lists them. */
  readonly combined = model<DiscussionOption[]>([]);
  /**
   * Every figure, the drawing and the exports count only posts saved within it. The inputs hold a
   * draft that applies only when the teacher asks: Chrome reports a change for every keystroke in
   * a date field, and a half-typed year would otherwise rebuild the network and flash an error.
   */
  readonly timeWindow = model<TimeWindow>(WHOLE_DISCUSSION);
  readonly close = output<void>();

  private readonly projectService = inject(ProjectService);
  protected readonly mergeOpen = signal(false);
  /** Read only once the section is opened. */
  protected readonly discussionOptions = computed<DiscussionOption[]>(() =>
    listDiscussions(this.projectService).filter(
      (option) => option.nodeId !== this.nodeId() || option.componentId !== this.componentId()
    )
  );
  protected readonly draftStart = signal('');
  protected readonly draftEnd = signal('');
  /** Shown by the view outside the panel, so the teacher still sees it after closing the panel. */
  readonly windowError = signal(false);
  protected readonly wholeDiscussion = computed(() => isWholeDiscussion(this.timeWindow()));
  protected readonly draftPending = computed(
    () =>
      this.draftStart() !== toLocalInput(this.timeWindow().start) ||
      this.draftEnd() !== toLocalInput(this.timeWindow().end)
  );

  /**
   * A window whose start is not before its end is refused and the applied one is kept, which the
   * view states in words beside the inputs. An empty or incomplete field is an open bound.
   */
  protected applyWindow(): void {
    if (!this.draftPending()) {
      return;
    }
    const parse = (value: string) => {
      const time = value ? new Date(value).getTime() : NaN;
      return Number.isNaN(time) ? null : time;
    };
    const window = { start: parse(this.draftStart()), end: parse(this.draftEnd()) };
    const valid = window.start == null || window.end == null || window.start < window.end;
    this.windowError.set(!valid);
    if (valid) {
      this.timeWindow.set(window);
      this.draftStart.set(toLocalInput(window.start));
      this.draftEnd.set(toLocalInput(window.end));
    }
  }

  protected clearWindow(): void {
    this.windowError.set(false);
    this.draftStart.set('');
    this.draftEnd.set('');
    this.timeWindow.set(WHOLE_DISCUSSION);
  }

  protected toggleCombined(option: DiscussionOption, combine: boolean): void {
    this.combined.set(
      this.discussionOptions().filter((candidate) =>
        candidate.nodeId === option.nodeId && candidate.componentId === option.componentId
          ? combine
          : this.isCombined(candidate)
      )
    );
  }

  protected isCombined(option: DiscussionOption): boolean {
    return this.combined().some(
      (other) => other.nodeId === option.nodeId && other.componentId === option.componentId
    );
  }
}
