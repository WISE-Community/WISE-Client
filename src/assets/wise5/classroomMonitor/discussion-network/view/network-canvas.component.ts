import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  NgZone,
  output,
  signal,
  viewChild
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { DirectedGraph } from 'graphology';
import Sigma from 'sigma';
import { EdgeCurvedArrowProgram } from '@sigma/edge-curve';
import { DiscussionNetwork } from '../analysis/discussionNetwork';
import { key, NodeMetrics, reciprocalTest } from '../graph/networkGraph';
import { boundCameraByDrawing, labelMeasurer, ViewMargins } from '../graph/panBounds';
import { ALL_LABELS_UP_TO_NODES, drawLabelWithHalo, drawNodeHoverOrFocus } from '../graph/labels';
import { formatWeight, pairWeights } from './networkView';

const COMMUNITY_COLORS = [
  '#1565c0',
  '#ef6c00',
  '#2e7d32',
  '#ad1457',
  '#6a1b9a',
  '#00838f',
  '#9e9d24',
  '#4e342e'
];
const DEPARTED_COLOR = '#9e9e9e';
const EDGE_COLOR = '#90a4ae';
const EDGE_HOVER_COLOR = '#1565c0';
const CAMERA_MS = 250;
/** Space in pixels between the outermost disc or label and the edge it can be dragged to. */
const VIEW_MARGIN = 8;
const WHEEL_HINT_MS = 1500;

/** A node selected on the drawing, at the pointer in the frame's coordinates. */
export interface NodeClick {
  id: number;
  x: number;
  y: number;
}

export interface EdgeClick {
  from: number;
  to: number;
}

/**
 * The drawing of a network, with its zoom, wheel and full-screen controls, and the only part of the
 * view that needs WebGL. Without WebGL it says so and hides the drawing and the controls that act on
 * it; the frame and whatever the view puts in it, such as the export menu and its error, stay.
 *
 * The view's own content goes into the frame, so that it follows the frame into full screen: the
 * default slot lies over the drawing, and `[graphControl]` elements join the controls.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.in-fullscreen]': 'fullscreen()' },
  imports: [MatButtonModule, MatIconModule, MatTooltipModule],
  selector: 'network-canvas',
  styleUrl: './network-canvas.component.scss',
  templateUrl: './network-canvas.component.html'
})
export class NetworkCanvasComponent implements AfterViewInit {
  /** The network on screen, which a focus narrows. */
  readonly network = input<DiscussionNetwork>(null);
  /** Where each node of the whole network sits; the drawing takes the positions of its nodes. */
  readonly positions = input<DirectedGraph>(null);
  readonly metrics = input<Map<number, NodeMetrics>>(new Map());
  readonly directed = input(true);
  readonly labels = input<Map<number, string>>(new Map());
  /** The node the view is focused on, which the drawing rings. */
  readonly focused = input<number>(null);
  readonly nodeClick = output<NodeClick>();
  readonly edgeClick = output<EdgeClick>();
  readonly fullscreenChange = output<boolean>();

  private readonly destroyRef = inject(DestroyRef);
  private readonly ngZone = inject(NgZone);
  private readonly container = viewChild<ElementRef<HTMLElement>>('graph');
  private readonly frame = viewChild<ElementRef<HTMLElement>>('frame');
  private readonly fullscreenState = signal(false);
  readonly fullscreen = this.fullscreenState.asReadonly();
  protected readonly fullscreenSupported = document.fullscreenEnabled === true;
  protected readonly fullscreenLabel = computed(() =>
    this.fullscreen() ? $localize`Exit full screen` : $localize`Full screen`
  );
  /** WebGL is missing or refused; the table and the figures above it still work. */
  readonly renderFailed = signal(false);
  protected readonly wheelHint = signal(false);
  private wheelHintTimer: ReturnType<typeof setTimeout>;
  private sigma: Sigma;

  constructor() {
    effect(() =>
      this.render(this.network(), this.positions(), this.metrics(), this.directed(), this.labels())
    );
    const onFullscreen = () => {
      const frame = this.frame()?.nativeElement;
      const fullscreen = frame != null && document.fullscreenElement === frame;
      this.fullscreenState.set(fullscreen);
      this.fit();
      this.fullscreenChange.emit(fullscreen);
    };
    document.addEventListener('fullscreenchange', onFullscreen);
    this.destroyRef.onDestroy(() => {
      document.removeEventListener('fullscreenchange', onFullscreen);
      clearTimeout(this.wheelHintTimer);
      this.sigma?.kill();
    });
  }

  /**
   * The wheel listener is in the capture phase, so that a plain wheel is stopped before sigma's own
   * listener inside the frame takes it. Both listeners run outside Angular, so that scrolling past
   * the network or resizing the page does not run change detection on every event.
   */
  ngAfterViewInit(): void {
    const frame = this.frame()?.nativeElement;
    const container = this.container()?.nativeElement;
    if (frame == null || container == null) {
      return;
    }
    const listener = (event: WheelEvent) => this.onWheel(event);
    // The canvas keeps its old size until sigma measures the container again, which it does only
    // when the window resizes, not when the page around the container changes its width.
    const resized =
      typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => this.fit());
    this.ngZone.runOutsideAngular(() => {
      frame.addEventListener('wheel', listener, { capture: true, passive: false });
      resized?.observe(container);
    });
    this.destroyRef.onDestroy(() => {
      frame.removeEventListener('wheel', listener, { capture: true });
      resized?.disconnect();
    });
  }

  private fit(): void {
    this.sigma?.resize();
    this.keepCameraInBounds();
    this.sigma?.refresh();
  }

  private render(
    shown: DiscussionNetwork,
    positions: DirectedGraph,
    metrics: Map<number, NodeMetrics>,
    directed: boolean,
    labels: Map<number, string>
  ): void {
    const container = this.container()?.nativeElement;
    if (container == null || shown == null || positions == null || this.renderFailed()) {
      return;
    }
    const graph = new DirectedGraph();
    const forceLabel = shown.nodes.length <= ALL_LABELS_UP_TO_NODES;
    const focused = this.focused();
    for (const node of shown.nodes) {
      const id = key(node.id);
      graph.addNode(id, {
        label: labels.get(node.id) ?? String(node.id),
        forceLabel,
        // Sigma draws a highlighted node with its hover drawer, which rings the focused one.
        highlighted: node.id === focused,
        x: positions.getNodeAttribute(id, 'x'),
        y: positions.getNodeAttribute(id, 'y'),
        size:
          5 +
          3 *
            Math.sqrt(
              directed ? node.weightedInDegree : node.weightedInDegree + node.weightedOutDegree
            ),
        color: node.departed
          ? DEPARTED_COLOR
          : COMMUNITY_COLORS[metrics.get(node.id).community % COMMUNITY_COLORS.length]
      });
    }
    if (directed) {
      const isReciprocal = reciprocalTest(shown.edges);
      for (const edge of shown.edges) {
        const ends = [key(edge.source), key(edge.target)] as const;
        graph.addDirectedEdgeWithKey(`${edge.source}>${edge.target}`, ...ends, {
          from: edge.source,
          to: edge.target,
          size: Math.min(1 + edge.weight, 6),
          color: EDGE_COLOR,
          label: formatWeight(edge.weight),
          // The same curvature bends the two directions to opposite sides, since they run opposite
          // ways
          type: isReciprocal(edge) ? 'curved' : 'arrow',
          curvature: 0.3
        });
      }
    } else {
      for (const [source, target, weight] of pairWeights(shown.edges)) {
        graph.addDirectedEdgeWithKey(`${source}-${target}`, key(source), key(target), {
          from: source,
          to: target,
          size: Math.min(1 + weight, 6),
          color: EDGE_COLOR,
          label: formatWeight(weight),
          type: 'line'
        });
      }
    }
    this.ngZone.runOutsideAngular(() => {
      if (this.sigma == null) {
        try {
          this.sigma = this.createSigma(graph, container);
        } catch {
          this.ngZone.run(() => this.renderFailed.set(true));
        }
      } else {
        this.sigma.setGraph(graph);
        // Sigma drops a hovered line that is no longer drawn without saying it was left.
        container.style.cursor = '';
        this.keepCameraInBounds();
      }
    });
  }

  /**
   * The camera cannot be dragged so far that the network leaves the frame, nor zoomed out to a dot
   * or in past a few nodes, and it does not rotate, which a two-finger gesture on a touch screen
   * would otherwise do by accident. Sigma 3.0.3 still moves the camera as if a twisting pinch had
   * rotated it, so such a pinch drifts the network slightly; a reset brings it back.
   */
  private createSigma(graph: DirectedGraph, container: HTMLElement): Sigma {
    const sigma = new Sigma(graph, container, {
      allowInvalidContainer: true,
      defaultEdgeType: 'arrow',
      edgeProgramClasses: { curved: EdgeCurvedArrowProgram },
      renderEdgeLabels: true,
      labelRenderedSizeThreshold: 0,
      defaultDrawNodeLabel: drawLabelWithHalo,
      defaultDrawNodeHover: drawNodeHoverOrFocus,
      minCameraRatio: 0.1,
      maxCameraRatio: 2,
      enableCameraRotation: false,
      enableEdgeEvents: true
    });
    // In place of cameraPanBoundaries, which bounds node centres rather than what is drawn; see
    // panBounds.ts. Sigma replaces this only when its settings change, which nothing here does.
    const measure = labelMeasurer(sigma);
    sigma.getCamera().clean = (state) =>
      boundCameraByDrawing(sigma, state, this.viewMargins(), measure);
    // Sigma cleaned its first state before this bound existed; without this, the first drag or
    // zoom snaps the network sideways to where the bound puts it.
    this.keepCameraInBounds(sigma);
    sigma.on('clickNode', ({ node, event }) => {
      const canvas = container.getBoundingClientRect();
      const frame = this.frame()?.nativeElement.getBoundingClientRect() ?? canvas;
      this.ngZone.run(() =>
        this.nodeClick.emit({
          id: Number(node),
          x: canvas.left - frame.left + event.x,
          y: canvas.top - frame.top + event.y
        })
      );
    });
    sigma.on('clickEdge', ({ edge }) => {
      const { from, to } = sigma.getGraph().getEdgeAttributes(edge);
      this.ngZone.run(() => this.edgeClick.emit({ from, to }));
    });
    const hover = (edge: string, on: boolean) => {
      sigma.getGraph().setEdgeAttribute(edge, 'color', on ? EDGE_HOVER_COLOR : EDGE_COLOR);
      container.style.cursor = on ? 'pointer' : '';
    };
    sigma.on('enterEdge', ({ edge }) => hover(edge, true));
    sigma.on('leaveEdge', ({ edge }) => hover(edge, false));
    return sigma;
  }

  /** Applies the camera bound to the current view, which sigma only does when the view moves. */
  private keepCameraInBounds(sigma = this.sigma): void {
    const camera = sigma?.getCamera();
    camera?.setState(camera.validateState(camera.getState()));
  }

  /** Room for the zoom buttons, and for the focus label when it lies over the canvas. */
  private viewMargins(): ViewMargins {
    const canvas = this.container()?.nativeElement.getBoundingClientRect();
    const frame = this.frame()?.nativeElement;
    const controls = frame?.querySelector('.graph-controls')?.getBoundingClientRect();
    const focusLabel = frame?.querySelector('.focus-label')?.getBoundingClientRect();
    const covered = (length: number) => Math.max(0, length);
    return {
      top: VIEW_MARGIN + (canvas && focusLabel ? covered(focusLabel.bottom - canvas.top) : 0),
      right: VIEW_MARGIN + (canvas && controls ? covered(canvas.right - controls.left) : 0),
      bottom: VIEW_MARGIN,
      left: VIEW_MARGIN
    };
  }

  protected zoomIn(): void {
    this.sigma?.getCamera().animatedZoom({ duration: CAMERA_MS });
  }

  protected zoomOut(): void {
    this.sigma?.getCamera().animatedUnzoom({ duration: CAMERA_MS });
  }

  /** Back to the whole network, centred, however far it was dragged or zoomed. */
  protected resetView(): void {
    this.sigma?.getCamera().animatedReset({ duration: CAMERA_MS });
  }

  protected toggleFullscreen(): void {
    const frame = this.frame()?.nativeElement;
    // Refused when a permissions policy or an embedding frame forbids it; the view stays as it is.
    const request =
      document.fullscreenElement === frame ? document.exitFullscreen() : frame?.requestFullscreen();
    request?.catch(() => {});
  }

  /**
   * A plain wheel scrolls the page, so a teacher scrolling down the grading view is not caught by
   * the network; Ctrl or Command with the wheel, which is also what a trackpad pinch sends, zooms
   * it. Sigma takes every wheel event it sees, so a plain one is stopped before it reaches sigma.
   * In full screen there is no page to scroll, so every wheel zooms. Sigma leaves the event alone
   * once the zoom limit is reached, and the browser would then zoom the whole page instead.
   */
  protected onWheel(event: WheelEvent): void {
    if (event.ctrlKey || event.metaKey || this.fullscreen()) {
      event.preventDefault();
      return;
    }
    event.stopImmediatePropagation();
    clearTimeout(this.wheelHintTimer);
    this.wheelHintTimer = setTimeout(
      () => this.ngZone.run(() => this.wheelHint.set(false)),
      WHEEL_HINT_MS
    );
    if (!this.wheelHint()) {
      this.ngZone.run(() => this.wheelHint.set(true));
    }
  }
}
