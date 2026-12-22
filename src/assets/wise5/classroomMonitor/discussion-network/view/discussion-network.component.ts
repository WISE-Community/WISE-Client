import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  OnInit,
  signal,
  viewChild
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NgTemplateOutlet } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatDialog, MatDialogRef } from '@angular/material/dialog';
import { Dialog } from '@angular/cdk/dialog';
import { FullscreenOverlayContainer, OverlayContainer } from '@angular/cdk/overlay';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule, MatMenuTrigger } from '@angular/material/menu';
import { MatTooltipModule } from '@angular/material/tooltip';
import { ConfigService } from '../../../services/configService';
import {
  DiscussionNetwork,
  egoNetwork,
  getHiddenPostIds,
  NetworkNode,
  NetworkUnit
} from '../analysis/discussionNetwork';
import { buildNetworkUnits, UnitsOptions } from '../analysis/networkUnits';
import { isWholeDiscussion, TimeWindow, WHOLE_DISCUSSION } from '../analysis/timeWindow';
import {
  DiscussionComponentRef,
  DiscussionNetworkDataService,
  getDiscussionComponentRefs,
  mergeComponentRefs,
  NetworkDiscussion
} from '../data/discussionNetworkData.service';
import { analyseNetwork, layOut, NodeMetrics, toGraph } from '../graph/networkGraph';
import { ConversationItem, edgeConversation, nodeConversation } from '../analysis/edgeConversation';
import {
  EdgeConversationData,
  EdgeConversationDialogComponent
} from './edge-conversation-dialog.component';
import { ProjectService } from '../../../services/projectService';
import { NetworkAdvancedComponent, PeerGroupingOption } from './network-advanced.component';
import { NetworkSummaryComponent } from './network-summary.component';
import { NetworkTimeComponent } from './network-time.component';
import { isAuthorRecordingEnabled } from '../../../components/discussion/domain/discussionSettings';
import { tableHeaders } from './table-headers';
import {
  NodeConversationData,
  NodeConversationDialogComponent
} from './node-conversation-dialog.component';
import { NetworkCanvasComponent, NodeClick } from './network-canvas.component';
import { NetworkExportMenuComponent } from './network-export-menu.component';
import { NetworkFiltersComponent } from './network-filters.component';
import { LoadedPosts, NetworkLoaderService } from './network-loader.service';
import { NetworkReadingGuideComponent } from './network-reading-guide.component';
import { NetworkTableComponent } from './network-table.component';
import {
  columnLabel,
  columnTitle,
  describeWindow,
  discussionTitle,
  DiscussionOption,
  ExtraColumn,
  EXTRA_COLUMNS,
  formatWeight,
  NetworkRow,
  pairWeights,
  sameShape
} from './networkView';

let nextInstance = 0;

/**
 * The who-replied-to-whom network of one Discussion for the Classroom Monitor, with the
 * Discussions the teacher combines with it.
 *
 * Its posts come from a NetworkLoaderService of its own, which keeps them current from the teacher
 * socket. Hiding flags apply live only when this teacher saves them, since the socket does not
 * carry a flag saved by a co-teacher; such a flag shows at the next full load. A failed load keeps
 * the last network on screen, says it is out of date, and cannot be exported.
 *
 * Both units of analysis are built from the same snapshot. When they turn out to be the same
 * network, only one is shown and the view says so; otherwise the teacher switches between them.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MatButtonModule,
    MatButtonToggleModule,
    MatCheckboxModule,
    MatIconModule,
    MatMenuModule,
    MatTooltipModule,
    NetworkAdvancedComponent,
    NetworkCanvasComponent,
    NetworkExportMenuComponent,
    NetworkFiltersComponent,
    NetworkReadingGuideComponent,
    NetworkSummaryComponent,
    NetworkTableComponent,
    NetworkTimeComponent,
    NgTemplateOutlet
  ],
  // A dialog of its own, whose overlay follows the network into full screen; the application's
  // overlay stays on the body, where a full-screen element would cover it.
  providers: [
    DiscussionNetworkDataService,
    NetworkLoaderService,
    MatDialog,
    Dialog,
    { provide: OverlayContainer, useClass: FullscreenOverlayContainer }
  ],
  selector: 'discussion-network',
  styleUrls: ['./network-panels.scss', './discussion-network.component.scss'],
  templateUrl: './discussion-network.component.html'
})
export class DiscussionNetworkComponent implements OnInit {
  readonly nodeId = input.required<string>();
  readonly componentId = input.required<string>();
  readonly componentContent = input<any>();
  readonly periodId = input<number>(-1);
  /**
   * False while the tab holding the network is not shown. Its tab keeps it alive, so without this
   * it would go on downloading and recomputing for nobody; changes meanwhile are caught up in one
   * load when it is shown again.
   */
  readonly active = input<boolean>(true);

  private readonly configService = inject(ConfigService);
  private readonly dialog = inject(MatDialog);
  private conversation: MatDialogRef<unknown>;
  private readonly destroyRef = inject(DestroyRef);
  private readonly changeDetector = inject(ChangeDetectorRef);
  private readonly projectService = inject(ProjectService);
  private readonly loader = inject(NetworkLoaderService);
  private readonly host: ElementRef<HTMLElement> = inject(ElementRef);
  private readonly canvas = viewChild<NetworkCanvasComponent>('canvas');
  protected readonly fullscreen = computed(() => this.canvas()?.fullscreen() ?? false);
  protected readonly failed = this.loader.failed;
  protected readonly loading = this.loader.loading;
  protected readonly loadedAt = this.loader.loadedAt;
  /** Other Discussions combined with this one, in the order the unit lists them. */
  protected readonly combined = signal<DiscussionOption[]>([]);
  private readonly discussions = computed<NetworkDiscussion[]>(() => [
    {
      nodeId: this.nodeId(),
      componentId: this.componentId(),
      title: discussionTitle(this.projectService, this.nodeId(), this.componentId()),
      components: getDiscussionComponentRefs(
        this.nodeId(),
        this.componentId(),
        this.componentContent()
      )
    },
    ...this.combined()
      .filter((option) => !this.isGraded(option))
      .map((option) => ({
        ...option,
        components: getDiscussionComponentRefs(
          option.nodeId,
          option.componentId,
          this.projectService.getComponent?.(option.nodeId, option.componentId)
        )
      }))
  ]);
  /**
   * Every component whose posts are loaded. A component that two combined Discussions both show
   * is asked for once, and a post that comes back twice is one post (see buildDiscussionScope).
   * Compared by content, so that combining a Discussion whose components are already loaded, such
   * as one the graded Discussion shows, does not download the same posts again.
   */
  private readonly refs = computed<DiscussionComponentRef[]>(
    () => mergeComponentRefs(this.discussions().map((discussion) => discussion.components)),
    { equal: (a, b) => JSON.stringify(a) === JSON.stringify(b) }
  );

  /**
   * Read again with every configuration the ConfigService retrieves, and once more when a file is
   * built, so a permission withdrawn while the network is open cannot still produce an identified
   * export of the posts already loaded.
   */
  protected readonly canViewStudentNames = signal(this.readCanViewStudentNames());
  protected readonly allowIdentified = () => this.refreshPermissions();
  protected readonly excludeHidden = signal(false);
  protected readonly recordedAuthorsOnly = signal(false);
  protected readonly activeOnly = signal(false);
  /**
   * Offered only when some authors were inferred, of a post shown or of a post a shown reply
   * answers. The sources stay inferred while the check is on, so it stays offered.
   */
  protected readonly offerRecordedOnly = computed(() => {
    const authorship = this.units()?.students.authorship;
    return (
      authorship != null &&
      authorship.postSources.inferred +
        authorship.replierSources.inferred +
        authorship.targetSources.inferred >
        0
    );
  });
  /**
   * A node id means a workgroup in one unit and a student in the other, so the selection keeps its
   * unit and narrows the view only while that unit is the one shown. The units can stop being the
   * same between two loads, which changes the shown unit without the teacher switching it.
   */
  private readonly selection = signal<{ unit: NetworkUnit; id: number }>(null);
  protected readonly focusRemoved = signal(false);
  protected readonly unit = signal<NetworkUnit>('team');
  /**
   * With direction ignored, the drawing, the table and every figure on screen treat a pair that
   * replied either way as one tie. The exports always keep each reply's direction.
   */
  protected readonly directed = signal(true);
  /** Every figure, the drawing and the exports count only posts saved within it. */
  protected readonly timeWindow = signal<TimeWindow>(WHOLE_DISCUSSION);
  private readonly wholeDiscussion = computed(() => isWholeDiscussion(this.timeWindow()));
  protected readonly appliedWindow = computed(() => describeWindow(this.timeWindow()));
  /**
   * The installed posts with the Discussions the exports describe. While the posts were loaded
   * for the components the current choice needs, the choice can still differ from the one they
   * were installed for, by a Discussion whose components were all loaded already; the posts are
   * the same, so they then describe the current choice.
   */
  protected readonly loaded = computed<LoadedPosts>(() => {
    const installed = this.loader.installed();
    if (installed == null || installed.refs !== JSON.stringify(this.refs())) {
      return installed;
    }
    const discussions = this.discussions();
    return JSON.stringify(discussions) === JSON.stringify(installed.discussions)
      ? installed
      : { ...installed, discussions };
  });
  private readonly snapshot = computed(() => this.loaded()?.snapshot ?? null);
  /** The Discussions on screen, which lag the teacher's choice until their posts arrive. */
  protected readonly loadedDiscussions = computed(() => this.loaded()?.discussions ?? []);
  protected readonly filtersOpen = signal(false);
  protected readonly helpOpen = signal(false);
  /** Keeps the ids of the panels and notes unique if more than one network is on the page. */
  protected readonly idPrefix = `sna-${nextInstance++}`;
  private readonly filtersToggle = viewChild('filtersToggle', { read: ElementRef });
  private readonly helpToggle = viewChild('helpToggle', { read: ElementRef });
  /** Opens the team or student menu where the node was clicked, or below the full-screen list. */
  private readonly graphMenuTrigger = viewChild('graphMenuTrigger', { read: MatMenuTrigger });
  protected readonly pickerActionsElement = viewChild('pickerActions', {
    read: ElementRef<HTMLButtonElement>
  });
  protected readonly pickerParticipant = signal<number>(null);
  protected readonly tieParticipant = signal<{ unit: NetworkUnit; id: number }>(null);
  private tiesOpener: HTMLElement;
  private tiesFocusTimer: ReturnType<typeof setTimeout>;
  protected readonly tieParticipantLabel = computed(() => {
    const participant = this.tieParticipant();
    return participant?.unit === this.network()?.unit
      ? this.nodeLabels().get(participant?.id)
      : null;
  });
  protected readonly ties = computed(() => {
    const participant = this.tieParticipant();
    const shown = this.shown();
    if (participant == null || shown == null || participant.unit !== shown.unit) {
      return [];
    }
    const directed = this.directed();
    const displayed = directed
      ? shown.edges
      : pairWeights(shown.edges).map(([source, target, weight]) => ({ source, target, weight }));
    const labels = this.nodeLabels();
    return displayed
      .filter(({ source, target }) => source === participant.id || target === participant.id)
      .map(({ source, target, weight }) => ({
        source,
        target,
        weight,
        counterpart: labels.get(source === participant.id ? target : source),
        direction: directed ? (source === participant.id ? 'outgoing' : 'incoming') : 'undirected'
      }));
  });
  protected readonly menuAnchor = signal({ x: 0, y: 0 });
  /** How many filters differ from their defaults, shown on the button that opens them. */
  protected readonly activeFilters = computed(
    () =>
      [
        this.excludeHidden(),
        this.offerRecordedOnly() && this.recordedAuthorsOnly(),
        this.combined().length > 0,
        !this.wholeDiscussion()
      ].filter(Boolean).length
  );
  /** The teacher changed which Discussions are combined and their posts are still loading. */
  protected readonly combining = computed(
    () =>
      this.loader.installed() != null &&
      this.loader.installed().refs !== JSON.stringify(this.refs())
  );
  protected readonly exportUnavailable = computed(
    () => this.failed() || this.snapshot() == null || this.combining()
  );

  protected readonly unitsOptions = computed<UnitsOptions>(() => ({
    periodId: this.periodId(),
    excludeHidden: this.excludeHidden(),
    window: this.timeWindow(),
    recordedAuthorsOnly: this.recordedAuthorsOnly(),
    activeOnly: this.activeOnly() && !this.wholeDiscussion()
  }));
  protected readonly units = computed(() => {
    const snapshot = this.snapshot();
    return snapshot == null ? null : buildNetworkUnits(snapshot, this.unitsOptions());
  });
  protected readonly scope = computed(() => this.units()?.scope);
  protected readonly untimed = computed(() => this.units()?.untimed ?? 0);
  /** What a file's description says about the filters it was built with. */
  protected readonly exportContext = computed(() => ({
    window: this.timeWindow(),
    untimed: this.untimed(),
    periodId: this.periodId(),
    excludeHidden: this.excludeHidden(),
    recordedAuthorsOnly: this.recordedAuthorsOnly(),
    activeOnly: this.unitsOptions().activeOnly
  }));
  /** Null until loaded; true when the team and student networks were found to be the same. */
  protected readonly sameNetwork = computed(() => this.units()?.same ?? null);
  /**
   * The student network rests on who in a team wrote each post. With no Discussion asking teams to
   * record it and no post that recorded it, every post of a team of two or more has no known
   * author, so only the team network is offered.
   */
  protected readonly studentUnitOffered = computed(() => {
    const authorship = this.units()?.students.authorship;
    const recorded =
      authorship != null &&
      authorship.postSources.recorded + authorship.replierSources.recorded > 0;
    return (
      recorded ||
      this.refs().some((ref) =>
        isAuthorRecordingEnabled(
          ref.nodeId === this.nodeId() && ref.componentId === this.componentId()
            ? this.componentContent()
            : this.projectService.getComponent?.(ref.nodeId, ref.componentId)
        )
      )
    );
  });
  private readonly showsStudents = computed(() => {
    const units = this.units();
    return units != null && !units.same && this.studentUnitOffered() && this.unit() === 'student';
  });
  /** Inferred authorship is reported beside the note that the two units are the same. */
  protected readonly studentAuthorship = computed(() => this.units()?.students.authorship);
  protected readonly network = computed<DiscussionNetwork>(() => {
    const units = this.units();
    if (units == null) {
      return null;
    }
    return this.showsStudents() ? units.students : units.teams;
  });
  /**
   * On the whole network the teacher selected, never on an ego view; see NodeMetrics. Always
   * directed, since the exports use it.
   */
  protected readonly analysis = computed(() => {
    const network = this.network();
    return network == null ? null : analyseNetwork(network);
  });
  /** The figures on screen, with direction ignored when the teacher chose so. */
  protected readonly shownAnalysis = computed(() => {
    const network = this.network();
    if (network == null) {
      return null;
    }
    return this.directed() ? this.analysis() : analyseNetwork(network, true);
  });
  protected readonly metrics = computed(
    () => this.shownAnalysis()?.nodes ?? new Map<number, NodeMetrics>()
  );
  protected readonly workgroupOfStudent = computed(
    () =>
      new Map(
        (this.snapshot()?.students ?? []).map((student) => [student.userId, student.workgroupId])
      )
  );
  protected readonly peerGroupings: PeerGroupingOption[] = (
    this.projectService.getPeerGroupings?.() ?? []
  ).map((grouping) => ({ tag: grouping.tag, name: grouping.name }));
  protected readonly availableColumns = computed(() =>
    this.directed() ? EXTRA_COLUMNS : EXTRA_COLUMNS.filter((column) => !column.directedOnly)
  );
  /** A column the teacher chose stays chosen while direction is ignored and returns after. */
  protected readonly shownColumns = signal<ExtraColumn[]>([]);
  protected readonly headers = computed(() =>
    tableHeaders(this.network()?.unit ?? 'team', this.directed())
  );
  protected readonly tableColumns = computed(() =>
    this.shownColumns().filter((column) => this.availableColumns().includes(column))
  );
  protected readonly advancedOpen = signal(false);
  protected readonly timeOpen = signal(false);
  private readonly studentNames = computed(() => {
    this.snapshot();
    const names = new Map<number, string>();
    for (const entry of this.configService.getClassmateUserInfos() ?? []) {
      for (const user of entry.users ?? []) {
        if (user?.id != null && user.name) {
          names.set(user.id, user.name);
        }
      }
    }
    return names;
  });
  /**
   * Laid out on the whole discussion's network, so a node stays put when the view narrows to it or
   * the window moves, and two windows can be compared by eye.
   */
  private readonly layoutNetwork = computed(
    () => {
      const units = this.units();
      if (units == null) {
        return null;
      }
      return this.showsStudents() ? units.wholeStudents : units.wholeTeams;
    },
    // A new time window, a flag, or a post that adds no tie rebuilds the network but not its
    // shape, and the layout, the costliest step, is then kept.
    { equal: sameShape }
  );
  protected readonly positions = computed(() => {
    const network = this.layoutNetwork();
    if (network == null) {
      return null;
    }
    const graph = toGraph(network);
    layOut(graph);
    return graph;
  });
  protected readonly nodeLabels = computed(() => {
    const network = this.network();
    return new Map((network?.nodes ?? []).map((node) => [node.id, this.label(node, network.unit)]));
  });
  protected readonly selected = computed(() => {
    const selection = this.selection();
    return selection != null &&
      selection.unit === this.network()?.unit &&
      this.nodeLabels().has(selection.id)
      ? selection.id
      : null;
  });
  protected readonly focusedLabel = computed(() => this.nodeLabels().get(this.selected()) ?? '');
  protected readonly shown = computed(() => {
    const network = this.network();
    const selected = this.selected();
    return network == null || selected == null ? network : egoNetwork(network, selected);
  });
  protected readonly rows = computed<NetworkRow[]>(() => {
    const shown = this.shown();
    const metrics = this.metrics();
    const graph = this.shownAnalysis()?.graph;
    const directed = this.directed();
    return (shown?.nodes ?? [])
      .map((node) => ({
        ...node,
        ...metrics.get(node.id),
        label: this.label(node, shown.unit),
        contacts: graph?.undirected[graph.index.get(node.id)]?.size ?? 0,
        exchanged: node.weightedInDegree + node.weightedOutDegree
      }))
      .sort((a, b) =>
        directed
          ? b.weightedInDegree - a.weightedInDegree ||
            b.weightedOutDegree - a.weightedOutDegree ||
            a.id - b.id
          : b.exchanged - a.exchanged || b.contacts - a.contacts || a.id - b.id
      );
  });
  protected readonly formatWeight = formatWeight;
  /** The label of a node in the files, read when each file is built. */
  protected readonly labelOf = (node: NetworkNode, unit: NetworkUnit) => this.label(node, unit);

  constructor() {
    effect(() => this.revalidateFocus());
    this.destroyRef.onDestroy(() => {
      // The dialog is registered with the application's dialog service, which outlives this view;
      // left open, it would keep the page behind it hidden from screen readers.
      this.conversation?.close();
      clearTimeout(this.tiesFocusTimer);
    });
  }

  ngOnInit(): void {
    this.configService.configRetrieved$
      ?.pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.refreshPermissions());
    this.loader.start({ refs: this.refs, discussions: this.discussions, active: this.active });
  }

  /** Does nothing while a load is under way, which already brings the latest posts. */
  protected retry(): void {
    this.loader.retry();
  }

  private readCanViewStudentNames(): boolean {
    return this.configService.getPermissions()?.canViewStudentNames === true;
  }

  private refreshPermissions(): boolean {
    const allowed = this.readCanViewStudentNames();
    const withdrawn = this.canViewStudentNames() && !allowed;
    this.canViewStudentNames.set(allowed);
    if (withdrawn) {
      // The open dialog was given the names as text when it opened.
      this.conversation?.close();
    }
    return allowed;
  }

  protected revalidateFocus(): void {
    const selection = this.selection();
    const network = this.network();
    if (selection != null && network != null && this.selected() == null) {
      this.selection.set(null);
      this.focusRemoved.set(true);
    }
  }

  /** The network shows only this node and those it has a tie with. */
  protected focus(id: number): void {
    const unit = this.network()?.unit;
    this.focusRemoved.set(false);
    this.selection.set(unit == null || !this.nodeLabels().has(id) ? null : { unit, id });
  }

  protected clearFocus(): void {
    this.selection.set(null);
    this.focusRemoved.set(false);
  }

  /** A click on a node opens its menu beside the pointer. */
  protected openNodeMenu({ id, x, y }: NodeClick): void {
    const trigger = this.graphMenuTrigger();
    if (trigger == null) {
      return;
    }
    this.menuAnchor.set({ x, y });
    trigger.menuData = { id };
    // The anchor has to be in place before the menu measures where to open.
    this.changeDetector.detectChanges();
    trigger.openMenu();
  }

  /** Moving the overlay in or out of the full-screen frame takes focus out of an open dialog. */
  protected closeConversation(): void {
    this.conversation?.close();
  }

  protected pickParticipant(value: string): void {
    this.pickerParticipant.set(value === '' ? null : Number(value));
  }

  protected showTies(id: number, opener?: HTMLElement): void {
    const unit = this.network()?.unit;
    if (unit == null || !this.nodeLabels().has(id)) {
      return;
    }
    this.tiesOpener = opener;
    this.tieParticipant.set({ unit, id });
    clearTimeout(this.tiesFocusTimer);
    this.tiesFocusTimer = setTimeout(() =>
      this.host.nativeElement.querySelector<HTMLElement>('.tie-panel-title')?.focus()
    );
  }

  protected closeTies(): void {
    this.tieParticipant.set(null);
    this.restoreTieFocus(this.tiesOpener);
  }

  private restoreTieFocus(origin?: HTMLElement): void {
    const host = this.host.nativeElement;
    const fallback =
      host.querySelector<HTMLElement>('.tie-panel-close') ??
      host.querySelector<HTMLElement>(this.fullscreen() ? '.node-picker' : 'button.team') ??
      this.filtersToggle()?.nativeElement;
    (origin?.isConnected && origin.getClientRects().length > 0 ? origin : fallback)?.focus();
  }

  /** Only offered while the two units differ; when they are the same there is one network. */
  protected setUnit(unit: NetworkUnit): void {
    if (this.sameNetwork() === false && unit !== this.unit()) {
      this.unit.set(unit);
      this.clearFocus();
    }
  }

  protected setDirected(directed: boolean): void {
    this.directed.set(directed);
  }

  protected columnLabel(column: ExtraColumn): string {
    return columnLabel(column, this.directed());
  }

  protected columnTitle(column: ExtraColumn): string {
    return columnTitle(column, this.directed());
  }

  protected toggleColumn(column: ExtraColumn, shown: boolean): void {
    this.shownColumns.set(
      EXTRA_COLUMNS.filter((c) => (c === column ? shown : this.shownColumns().includes(c)))
    );
  }

  /** The replies behind the tie from a to b, and with direction ignored those from b to a. */
  protected openConversation(a: number, b: number, origin?: HTMLElement): void {
    const network = this.network();
    const scope = this.scope();
    if (network == null || scope == null) {
      return;
    }
    const directed = this.directed();
    const hidden = getHiddenPostIds(this.snapshot()?.annotations ?? []);
    const conversation = edgeConversation(network, scope, a, b, directed, hidden);
    const labels = this.nodeLabels();
    this.conversation?.close();
    this.conversation = this.dialog.open<EdgeConversationDialogComponent, EdgeConversationData>(
      EdgeConversationDialogComponent,
      {
        data: {
          a: labels.get(a),
          b: labels.get(b),
          directed,
          conversation,
          labels,
          authorLabels: this.conversationAuthorLabels(conversation.items),
          formattedWeight: formatWeight(conversation.weight)
        },
        width: '720px',
        maxWidth: '95vw',
        maxHeight: '90vh',
        restoreFocus: origin == null
      }
    );
    if (origin != null) {
      this.conversation
        .afterClosed()
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe(() => this.restoreTieFocus(origin));
    }
  }

  /** Every reply the node wrote or received, which the dialog groups by direction or classmate. */
  protected openNodeConversation(id: number): void {
    const network = this.network();
    const scope = this.scope();
    if (network == null || scope == null) {
      return;
    }
    const hidden = getHiddenPostIds(this.snapshot()?.annotations ?? []);
    const labels = this.nodeLabels();
    const conversation = nodeConversation(network, scope, id, hidden);
    this.conversation?.close();
    this.conversation = this.dialog.open<NodeConversationDialogComponent, NodeConversationData>(
      NodeConversationDialogComponent,
      {
        data: {
          id,
          label: labels.get(id) ?? String(id),
          unit: network.unit,
          conversation,
          authorLabels: this.conversationAuthorLabels(conversation.items),
          labels
        },
        width: '960px',
        maxWidth: '95vw',
        maxHeight: '90vh'
      }
    );
  }

  private conversationAuthorLabels(items: ConversationItem[]): Map<number, string> {
    const ids = new Set(
      items.flatMap(({ reply, answered }) => [...reply.authorIds, ...(answered?.authorIds ?? [])])
    );
    return new Map([...ids].map((id) => [id, this.studentName(id)]));
  }

  private isGraded(option: DiscussionOption): boolean {
    return option.nodeId === this.nodeId() && option.componentId === this.componentId();
  }

  protected label(node: NetworkNode, unit: NetworkUnit): string {
    const name =
      unit === 'team'
        ? this.configService.getDisplayUsernamesByWorkgroupId(node.id) ||
          $localize`Team ${node.id}:workgroupId:`
        : this.studentName(node.id);
    return node.departed ? $localize`${name}:name: (left the class)` : name;
  }

  private studentName(userId: number): string {
    const name = this.canViewStudentNames() ? this.studentNames().get(userId) : null;
    return name || $localize`Student ${userId}:userId:`;
  }

  /** Closing a panel from inside it returns focus to the button that opened it. */
  protected closeFilters(): void {
    this.filtersOpen.set(false);
    this.filtersToggle()?.nativeElement.focus();
  }

  protected closeHelp(): void {
    this.helpOpen.set(false);
    this.helpToggle()?.nativeElement.focus();
  }
}
