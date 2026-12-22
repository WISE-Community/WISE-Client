import { DestroyRef, inject, Injectable, Injector, Signal, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { EMPTY, merge, Observable, of, Subject, Subscription } from 'rxjs';
import { auditTime, catchError, filter, map, skip } from 'rxjs/operators';
import { AnnotationService } from '../../../services/annotationService';
import { ConfigService } from '../../../services/configService';
import { TeacherWebSocketService } from '../../../services/teacherWebSocketService';
import {
  DiscussionComponentRef,
  DiscussionNetworkDataService,
  DiscussionSnapshot,
  mergeIntoSnapshot,
  NetworkDiscussion
} from '../data/discussionNetworkData.service';

const RELOAD_WINDOW_MS = 500;
/** How soon after a failed load the class's activity may start another one on its own. */
const RETRY_AFTER_FAILURE_MS = 5000;

/** A snapshot with the Discussions it was loaded for, which the exports describe. */
export interface LoadedPosts {
  snapshot: DiscussionSnapshot;
  discussions: NetworkDiscussion[];
  refs: string;
  components: DiscussionComponentRef[];
}

/** What the view asks to have loaded, read again whenever it changes. */
export interface LoadRequest {
  refs: Signal<DiscussionComponentRef[]>;
  /** The teacher's choice, recorded with the posts once they arrive. */
  discussions: Signal<NetworkDiscussion[]>;
  /** False while the network's tab is not shown. */
  active: Signal<boolean>;
}

interface LoadResult {
  snapshot?: DiscussionSnapshot;
  failed: boolean;
}

/**
 * Keeps the posts of the Discussions a network view shows, for that one view.
 *
 * A post or hiding flag that arrives over the socket is added to the loaded posts, and the history
 * is downloaded again only when the Discussions change or the socket reconnects, because the broker
 * keeps nothing for a subscriber that was away. The teacher topic carries students' posts but not
 * hiding flags saved by a teacher: a flag this teacher saves is taken from the local save, and a
 * flag a co-teacher saves is only seen at the next full load. Loads run one at a time: a request
 * made during a load runs once that load ends, so a class that keeps posting cannot keep the first
 * load from ever finishing, and a response is installed only if the Discussions it was loaded for
 * are still the ones asked for. A failed load keeps the last posts and says so. Nothing is kept
 * while the view is hidden or has nothing loaded to add to, since the next load downloads it all:
 * the teacher can retry at once, and later activity in the class retries on its own.
 */
@Injectable()
export class NetworkLoaderService {
  private readonly annotationService = inject(AnnotationService);
  private readonly configService = inject(ConfigService);
  private readonly dataService = inject(DiscussionNetworkDataService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly webSocketService = inject(TeacherWebSocketService);

  private readonly installedPosts = signal<LoadedPosts>(null);
  /** The posts last installed, with the Discussions chosen when they were. */
  readonly installed = this.installedPosts.asReadonly();
  private readonly failedState = signal(false);
  readonly failed = this.failedState.asReadonly();
  private readonly loadingState = signal(false);
  readonly loading = this.loadingState.asReadonly();
  private readonly loadedAtState = signal<Date>(null);
  readonly loadedAt = this.loadedAtState.asReadonly();

  private request: LoadRequest;
  private loadSubscription: Subscription = null;
  private reloadRequested = false;
  private staleWhileHidden = false;
  private failedAt: number = null;
  private retryTimer: ReturnType<typeof setTimeout> = null;
  /** Posts and flags from the socket that are not yet in the loaded snapshot. */
  private pending: { posts: any[]; annotations: any[] } = { posts: [], annotations: [] };
  private readonly pendingArrived = new Subject<void>();

  constructor() {
    this.destroyRef.onDestroy(() => {
      clearTimeout(this.retryTimer);
      this.loadSubscription?.unsubscribe();
    });
  }

  start(request: LoadRequest): void {
    this.request = request;
    const isRequested = (work: any) =>
      request
        .refs()
        .some((ref) => ref.nodeId === work?.nodeId && ref.componentId === work?.componentId);
    const isFlag = (annotation: any) => annotation?.type === 'inappropriateFlag';
    const rxStomp = this.webSocketService.rxStomp;
    // connected$ replays the current state, which is not a reconnect
    const reconnected$ = rxStomp?.connected$.pipe(skip(rxStomp.connected() ? 1 : 0)) ?? EMPTY;
    // Arrivals are sampled rather than debounced: a debounce restarts on every post, so a class
    // posting faster than the window would never have them applied.
    merge(
      this.webSocketService.newStudentWorkReceived$.pipe(
        filter(({ studentWork }) => isRequested(studentWork)),
        map(({ studentWork }) => ({ post: studentWork }))
      ),
      merge(
        this.webSocketService.newAnnotationReceived$,
        this.annotationService.annotationSavedToServer$
      ).pipe(
        filter(isFlag),
        map((annotation) => ({ annotation }))
      )
    )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((item: { post?: any; annotation?: any }) => {
        if (!request.active()) {
          this.staleWhileHidden = true;
          return;
        }
        if (item.post != null) {
          this.pending.posts.push(item.post);
        } else {
          this.pending.annotations.push(item.annotation);
        }
        this.pendingArrived.next();
      });
    this.pendingArrived
      .pipe(auditTime(RELOAD_WINDOW_MS), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.applyPending());
    merge(toObservable(request.refs, { injector: this.injector }), reconnected$)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.reload());
    this.configService.configRetrieved$
      ?.pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.refreshRoster());
    toObservable(request.active, { injector: this.injector })
      .pipe(
        filter((active) => active && this.staleWhileHidden),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe(() => {
        this.staleWhileHidden = false;
        this.reload();
      });
  }

  /** Does nothing while a load is under way, which already brings the latest posts. */
  retry(): void {
    if (this.loadSubscription == null) {
      this.reload();
    }
  }

  /** The loaded posts stay; only who is in the class is read again. */
  private refreshRoster(): void {
    if (!this.request.active()) {
      this.staleWhileHidden = true;
      return;
    }
    const loaded = this.installedPosts();
    if (loaded != null) {
      this.installedPosts.set({
        ...loaded,
        snapshot: { ...loaded.snapshot, ...this.dataService.readRoster() }
      });
    }
  }

  /**
   * Waits for a load in progress, which applies what is pending once it has the posts. Posts are
   * checked against the Discussions the snapshot was loaded for, which may no longer be the ones
   * they were admitted for.
   */
  private applyPending(): void {
    if (!this.request.active()) {
      this.takePending();
      this.staleWhileHidden = true;
      return;
    }
    if (this.loadSubscription != null) {
      return;
    }
    const { posts, annotations } = this.takePending();
    if (posts.length === 0 && annotations.length === 0) {
      return;
    }
    const loaded = this.installedPosts();
    if (loaded == null || this.failedState()) {
      this.retrySoon();
      return;
    }
    const snapshot = mergeIntoSnapshot(loaded.snapshot, posts, annotations, loaded.components);
    if (snapshot == null) {
      this.reload();
    } else {
      this.installedPosts.set({ ...loaded, snapshot });
      this.loadedAtState.set(new Date());
    }
  }

  /**
   * Activity soon after a failure is not dropped for good: the load it would have started runs
   * once the wait is over, so a burst followed by a quiet class still recovers.
   */
  private retrySoon(): void {
    const wait = this.failedAt == null ? 0 : this.failedAt + RETRY_AFTER_FAILURE_MS - Date.now();
    if (wait <= 0) {
      this.reload();
    } else if (this.retryTimer == null) {
      this.retryTimer = setTimeout(() => {
        this.retryTimer = null;
        if (this.installedPosts() == null || this.failedState()) {
          this.reload();
        }
      }, wait);
    }
  }

  private takePending(): { posts: any[]; annotations: any[] } {
    const taken = this.pending;
    this.pending = { posts: [], annotations: [] };
    return taken;
  }

  private reload(): void {
    if (!this.request.active()) {
      this.staleWhileHidden = true;
      return;
    }
    if (this.loadSubscription != null) {
      this.reloadRequested = true;
      return;
    }
    const refs = this.request.refs();
    const loadedFor = JSON.stringify(refs);
    clearTimeout(this.retryTimer);
    this.retryTimer = null;
    this.loadingState.set(true);
    let finished = false;
    const subscription = this.load(refs).subscribe((result) => {
      finished = true;
      this.loadSubscription = null;
      this.loadingState.set(false);
      if (loadedFor === JSON.stringify(this.request.refs())) {
        this.failedState.set(result.failed);
        this.failedAt = result.failed ? Date.now() : null;
        if (result.failed) {
          this.takePending();
        } else {
          this.installedPosts.set({
            snapshot: result.snapshot,
            // The choice now, not at the request: it may have changed meanwhile without
            // changing the components loaded.
            discussions: this.request.discussions(),
            refs: loadedFor,
            components: refs
          });
          this.loadedAtState.set(new Date());
          // Arrivals during the load may already be in it; merging keeps one copy of each.
          this.applyPending();
        }
      } else {
        this.reloadRequested = true;
      }
      if (this.reloadRequested) {
        this.reloadRequested = false;
        this.reload();
      }
    });
    // A load that answered at once has already finished, and may have started the next one.
    if (!finished) {
      this.loadSubscription = subscription;
    }
  }

  private load(refs: DiscussionComponentRef[]): Observable<LoadResult> {
    return this.dataService.loadSnapshot(refs).pipe(
      map((snapshot) => ({ snapshot, failed: false })),
      catchError(() => of({ failed: true }))
    );
  }
}
