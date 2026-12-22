import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  signal
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NgTemplateOutlet } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { MatDividerModule } from '@angular/material/divider';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatTooltipModule } from '@angular/material/tooltip';
import * as FileSaver from 'file-saver';
import { forkJoin, of } from 'rxjs';
import { catchError, map, take } from 'rxjs/operators';
import { ConfigService } from '../../../services/configService';
import { DiscussionNetwork, NetworkNode, NetworkUnit } from '../analysis/discussionNetwork';
import { NetworkUnits, UnitsOptions } from '../analysis/networkUnits';
import { DiscussionNetworkDataService } from '../data/discussionNetworkData.service';
import { buildAnalysisSuite, SuiteFile, SuitePeerGrouping } from '../export/analysisSuite';
import {
  DescriptionContext,
  describeNetworkExport,
  pseudonymPopulation
} from '../export/exportDescription';
import {
  buildNetworkExport,
  createPseudonymMapping,
  toDynamicGexf,
  toStaticGexf
} from '../export/networkExport';
import { createZip } from '../export/zip';
import { NetworkAnalysis } from '../graph/networkGraph';
import { PeerGroupingOption } from './network-advanced.component';
import { LoadedPosts } from './network-loader.service';

/** The posts and filters a full export is computed from, fixed when the teacher asks for it. */
interface Frozen {
  loaded: LoadedPosts;
  options: UnitsOptions;
}

/**
 * The export button and its menu: the static and dynamic GEXF files of the network on screen, and
 * the archive of everything for analysis. Every file is computed from the posts and filters on
 * screen, always with reply direction, whichever direction the screen shows.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MatButtonModule,
    MatDividerModule,
    MatIconModule,
    MatMenuModule,
    MatTooltipModule,
    NgTemplateOutlet
  ],
  selector: 'network-export-menu',
  styleUrl: './network-export-menu.component.scss',
  templateUrl: './network-export-menu.component.html'
})
export class NetworkExportMenuComponent {
  readonly network = input<DiscussionNetwork>(null);
  /** The directed analysis of the network, which every file uses. */
  readonly analysis = input<NetworkAnalysis>(null);
  readonly units = input<NetworkUnits>(null);
  readonly loaded = input<LoadedPosts>(null);
  readonly options = input<UnitsOptions>(null);
  /** What the descriptions inside the files say about the filters. */
  readonly context = input<Omit<DescriptionContext, 'discussions'>>(null);
  /** No posts, posts that failed to load, or posts of a changed choice still loading. */
  readonly unavailable = input(true);
  readonly componentId = input.required<string>();
  readonly canViewStudentNames = input(false);
  /**
   * Reads the permission again, so that no file uses one that has since been withdrawn while the
   * network was open.
   */
  readonly allowIdentified = input<() => boolean>(() => false);
  readonly label = input<(node: NetworkNode, unit: NetworkUnit) => string>((node) => `${node.id}`);
  readonly peerGroupings = input<PeerGroupingOption[]>([]);
  readonly idPrefix = input.required<string>();

  private readonly configService = inject(ConfigService);
  private readonly dataService = inject(DiscussionNetworkDataService);
  private readonly destroyRef = inject(DestroyRef);

  readonly identifiedExport = signal(false);
  readonly exporting = signal(false);
  /** Shown by the view inside the frame, so that an export started in full screen can still fail. */
  readonly exportFailed = signal(false);
  readonly blocked = computed(() => this.unavailable() || this.exporting());
  protected readonly notesId = computed(() => `${this.idPrefix()}-export-notes`);

  constructor() {
    effect(() => {
      if (!this.canViewStudentNames()) {
        this.identifiedExport.set(false);
      }
    });
  }

  fileStem(): string {
    const combined = (this.loaded()?.discussions.length ?? 0) > 1;
    return `reply-network-${this.componentId()}${combined ? '-combined' : ''}`;
  }

  /** Read when each file is built, so that none uses a permission that has since gone. */
  private isIdentifiedExport(): boolean {
    const allowed = this.allowIdentified()();
    if (!allowed) {
      this.identifiedExport.set(false);
    }
    return allowed && this.identifiedExport();
  }

  private periodNames(): Map<number, string> {
    return new Map<number, string>(
      this.configService.getPeriods().map((period: any) => [period.periodId, period.periodName])
    );
  }

  /**
   * Every file of the full export in one archive, computed from the snapshot and filters that were
   * on screen when the teacher asked, so that neither a reload nor a change made while the peer
   * groups load can leave two files describing different data.
   */
  suiteFiles(
    identified: boolean,
    date: Date,
    peerGroupings: SuitePeerGrouping[] = [],
    frozen: Frozen = { loaded: this.loaded(), options: this.options() }
  ): SuiteFile[] {
    const periods = this.periodNames();
    return buildAnalysisSuite({
      snapshot: frozen.loaded.snapshot,
      options: frozen.options,
      identified,
      discussions: frozen.loaded.discussions,
      peerGroupings,
      runId: this.configService.getRunId(),
      periodName: (periodId) => periods.get(periodId) ?? '',
      realLabel: (node, unit) => this.label()(node, unit),
      date
    });
  }

  /**
   * Today's groups of every peer grouping activity are read first, for the E-I table; an activity
   * whose groups cannot be read is listed as such rather than holding the export back.
   */
  exportSuite(): void {
    if (this.blocked()) {
      return;
    }
    const frozen: Frozen = { loaded: this.loaded(), options: this.options() };
    const stem = this.fileStem();
    const groupings$ =
      this.peerGroupings().length === 0
        ? of([] as SuitePeerGrouping[])
        : forkJoin(
            this.peerGroupings().map((grouping) =>
              this.dataService.loadPeerGroups(grouping.tag).pipe(
                take(1),
                map((groupOf) => ({ ...grouping, groupOf })),
                catchError(() => of({ ...grouping, groupOf: null }))
              )
            )
          );
    this.exporting.set(true);
    this.exportFailed.set(false);
    groupings$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((groupings) => {
      this.exporting.set(false);
      this.saveSafely(() => {
        // Only now, since the permission can be withdrawn while the groups load.
        const identified = this.isIdentifiedExport();
        const date = new Date();
        const files = this.suiteFiles(identified, date, groupings, frozen);
        const encoder = new TextEncoder();
        const zip = createZip(
          files.map((file) => ({ name: file.name, data: encoder.encode(file.content) })),
          date
        );
        const suffix = identified ? 'identified' : 'pseudonymous';
        FileSaver.saveAs(
          new Blob([zip], { type: 'application/zip' }),
          `${stem}-analysis-${suffix}.zip`
        );
      });
    });
  }

  /** Data the analysis cannot place, such as a post with no workgroup, says so instead of failing silently. */
  private saveSafely(save: () => void): void {
    try {
      save();
      this.exportFailed.set(false);
    } catch (error) {
      console.error(error);
      this.exportFailed.set(true);
    }
  }

  exportGexf(dynamic = false): void {
    if (this.blocked()) {
      return;
    }
    this.saveSafely(() => this.saveGexf(dynamic));
  }

  private saveGexf(dynamic: boolean): void {
    const network = this.network();
    const identified = this.isIdentifiedExport();
    const blob = new Blob([this.gexfContent(dynamic, new Date(), identified)], {
      type: 'application/xml'
    });
    const suffix = identified ? 'identified' : 'pseudonymous';
    const unit = network.unit === 'team' ? '' : '-students';
    const kind = dynamic ? 'dynamic' : 'static';
    FileSaver.saveAs(blob, `${this.fileStem()}${unit}-${kind}-${suffix}.gexf`);
  }

  gexfContent(dynamic: boolean, date: Date, identified = this.isIdentifiedExport()): string {
    const snapshot = this.loaded().snapshot;
    const network = this.network();
    const mapping = createPseudonymMapping(pseudonymPopulation(snapshot, network.unit));
    const periods = this.periodNames();
    const nodesById = new Map(network.nodes.map((node) => [node.id, node]));
    const data = buildNetworkExport(network, this.analysis().nodes, mapping, {
      identified,
      description: this.describeExport(network, dynamic),
      periodName: (periodId) => periods.get(periodId) ?? '',
      realLabel: (id) => this.label()(nodesById.get(id), network.unit)
    });
    return dynamic ? toDynamicGexf(data, date) : toStaticGexf(data, date);
  }

  describeExport(network: DiscussionNetwork, dynamic: boolean): string {
    const context = {
      ...this.context(),
      discussions: this.loaded()?.discussions.length ?? 0
    };
    return describeNetworkExport(network, context, dynamic);
  }
}
