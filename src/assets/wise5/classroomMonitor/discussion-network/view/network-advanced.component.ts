import { DecimalPipe, NgTemplateOutlet } from '@angular/common';
import {
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subscription } from 'rxjs';
import { NetworkUnit } from '../analysis/discussionNetwork';
import { DiscussionNetworkDataService } from '../data/discussionNetworkData.service';
import { NetworkAnalysis } from '../graph/networkGraph';
import { TRIAD_TYPES, dyadCensus, eiIndex, triadCensus } from '../metrics/census';

export interface PeerGroupingOption {
  tag: string;
  name: string;
}

/**
 * The advanced figures: every whole-network figure, the dyad and triad census, and the E-I index
 * over a peer grouping. It is created only while its section is open, so the censuses and the E-I
 * index are never computed for a teacher who does not ask for them.
 *
 * The E-I index uses today's peer groups of the chosen activity, which may not be the groups the
 * students were in when they posted. In the student unit a student's group is that of the workgroup
 * they are in today; a student in no workgroup, or whose workgroup is in no peer group, has no
 * known group and their ties are counted apart.
 */
@Component({
  imports: [DecimalPipe, NgTemplateOutlet],
  selector: 'network-advanced',
  styleUrl: './network-advanced.component.scss',
  templateUrl: './network-advanced.component.html'
})
export class NetworkAdvancedComponent {
  readonly analysis = input.required<NetworkAnalysis>();
  readonly unit = input.required<NetworkUnit>();
  /** The workgroup each student is in today, for the student unit's E-I index. */
  readonly workgroupOfStudent = input<Map<number, number | null>>(new Map());
  readonly peerGroupings = input<PeerGroupingOption[]>([]);
  /** Changes on every reload of the posts, which is when the peer groups are read again too. */
  readonly loadedAt = input<Date>(null);

  private readonly dataService = inject(DiscussionNetworkDataService);
  private readonly destroyRef = inject(DestroyRef);
  private loading: Subscription;

  protected readonly triadTypes = TRIAD_TYPES;
  protected readonly whole = computed(() => this.analysis().whole);
  /** Not given when a node belongs to no single period, since the census counts within periods. */
  protected readonly dyads = computed(() =>
    this.whole().periodConflicts > 0
      ? null
      : dyadCensus(this.analysis().graph, this.analysis().periodOf)
  );
  protected readonly triads = computed(() =>
    this.whole().periodConflicts > 0
      ? null
      : triadCensus(this.analysis().graph, this.analysis().periodOf)
  );
  protected readonly grouping = signal<string>(null);
  protected readonly peerGroups = signal<Map<number, number | null>>(null);
  protected readonly peerGroupsFailed = signal(false);
  protected readonly ei = computed(() => {
    const peerGroups = this.peerGroups();
    if (peerGroups == null) {
      return null;
    }
    const graph = this.analysis().graph;
    const groupOf = graph.ids.map((id) => {
      const workgroupId = this.unit() === 'team' ? id : this.workgroupOfStudent().get(id);
      return workgroupId == null ? null : (peerGroups.get(workgroupId) ?? null);
    });
    return eiIndex(graph, groupOf, this.analysis().undirected);
  });

  constructor() {
    effect(() => {
      this.loadedAt();
      const tag = untracked(() => this.grouping());
      if (tag != null) {
        untracked(() => this.fetch(tag));
      }
    });
  }

  protected chooseGrouping(tag: string): void {
    this.grouping.set(tag || null);
    this.peerGroups.set(null);
    this.peerGroupsFailed.set(false);
    this.loading?.unsubscribe();
    if (tag) {
      this.fetch(tag);
    }
  }

  /** Keeps the groups on screen until the new ones arrive, as the network does on a reload. */
  private fetch(tag: string): void {
    this.loading?.unsubscribe();
    this.loading = this.dataService
      .loadPeerGroups(tag)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (groups) => {
          this.peerGroupsFailed.set(false);
          this.peerGroups.set(groups);
        },
        error: () => this.peerGroupsFailed.set(true)
      });
  }
}
