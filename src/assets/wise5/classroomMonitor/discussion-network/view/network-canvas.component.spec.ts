import { Component, signal } from '@angular/core';
import { ComponentFixture, fakeAsync, flush, TestBed, tick } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { DirectedGraph } from 'graphology';
import { DiscussionNetwork } from '../analysis/discussionNetwork';
import { buildNetworkUnits } from '../analysis/networkUnits';
import { WHOLE_DISCUSSION } from '../analysis/timeWindow';
import { DiscussionSnapshot } from '../data/discussionNetworkData.service';
import { analyseNetwork, layOut, NodeMetrics, toGraph } from '../graph/networkGraph';
import { drawnExtent, labelMeasurer } from '../graph/panBounds';
import { EdgeClick, NetworkCanvasComponent, NodeClick } from './network-canvas.component';

// Teams 10 and 11 replied to each other; 12 replied to 10.
const three: DiscussionSnapshot = {
  posts: [
    { id: 1, workgroupId: 10, periodId: 1, serverSaveTime: 1, studentData: { isSubmit: true } },
    {
      id: 2,
      workgroupId: 11,
      periodId: 1,
      serverSaveTime: 2,
      studentData: {
        isSubmit: true,
        componentStateIdReplyingTo: 1,
        directReplyToComponentStateId: 1
      }
    },
    {
      id: 3,
      workgroupId: 10,
      periodId: 1,
      serverSaveTime: 3,
      studentData: {
        isSubmit: true,
        componentStateIdReplyingTo: 1,
        directReplyToComponentStateId: 2
      }
    },
    {
      id: 4,
      workgroupId: 12,
      periodId: 1,
      serverSaveTime: 4,
      studentData: {
        isSubmit: true,
        componentStateIdReplyingTo: 1,
        directReplyToComponentStateId: 1
      }
    }
  ],
  annotations: [],
  roster: [
    { workgroupId: 10, periodId: 1, userIds: [5] },
    { workgroupId: 11, periodId: 1, userIds: [6] },
    { workgroupId: 12, periodId: 1, userIds: [7] }
  ],
  students: [
    { userId: 5, periodId: 1, workgroupId: 10 },
    { userId: 6, periodId: 1, workgroupId: 11 },
    { userId: 7, periodId: 1, workgroupId: 12 }
  ]
};

/**
 * A WebGL context that accepts every call and draws nothing. Sigma cannot start without WebGL, which
 * a browser without a GPU does not offer, and no spec here reads what sigma drew.
 */
function inertWebGL(): WebGL2RenderingContext {
  const constants = WebGL2RenderingContext as any;
  // Sigma releases a context through this extension only when it is offered.
  const results: Record<string, unknown> = { getExtension: null };
  return new Proxy(Object.create(WebGL2RenderingContext.prototype), {
    get: (_, name) =>
      typeof constants[name] === 'number'
        ? constants[name]
        : () => (name in results ? results[name as string] : {})
  });
}

/** The view around the canvas: what it puts in the frame, and what it hears back. */
@Component({
  imports: [NetworkCanvasComponent],
  template: `<network-canvas
    [network]="network()"
    [positions]="positions()"
    [metrics]="metrics()"
    [directed]="directed()"
    [labels]="labels()"
    [focused]="focused()"
    (nodeClick)="nodeClicks.push($event)"
    (edgeClick)="edgeClicks.push($event)"
    (fullscreenChange)="fullscreenChanges.push($event)"
  >
    @if (exportFailed()) {
      <p class="export-error">The export could not be built from this data.</p>
    }
    <button graphControl class="export-menu">Export</button>
  </network-canvas>`
})
class HostComponent {
  readonly network = signal<DiscussionNetwork>(null);
  readonly positions = signal<DirectedGraph>(null);
  readonly metrics = signal(new Map<number, NodeMetrics>());
  readonly directed = signal(true);
  readonly labels = signal(new Map<number, string>());
  readonly focused = signal<number>(null);
  readonly exportFailed = signal(false);
  readonly nodeClicks: NodeClick[] = [];
  readonly edgeClicks: EdgeClick[] = [];
  readonly fullscreenChanges: boolean[] = [];
}

describe('NetworkCanvasComponent', () => {
  let fixture: ComponentFixture<HostComponent>;
  let host: HostComponent;
  let getContext: jasmine.Spy;

  beforeEach(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    getContext = spyOn(HTMLCanvasElement.prototype, 'getContext').and.callFake(function (
      this: HTMLCanvasElement,
      type: string,
      ...options: any[]
    ) {
      return type.includes('webgl') ? inertWebGL() : original.call(this, type, ...options);
    } as any);
    TestBed.configureTestingModule({ imports: [HostComponent] });
  });

  function create(): void {
    fixture = TestBed.createComponent(HostComponent);
    host = fixture.componentInstance;
  }

  function canvas(): any {
    return fixture.debugElement.query(By.directive(NetworkCanvasComponent)).componentInstance;
  }

  function frame(): HTMLElement {
    return fixture.nativeElement.querySelector('.graph-frame');
  }

  function button(name: string): HTMLButtonElement {
    return fixture.nativeElement.querySelector(`.graph-controls .${name}`);
  }

  /** The team network of a snapshot, laid out, as the view gives it to the canvas. */
  function draw(snapshot = three, directed = true): void {
    const network = buildNetworkUnits(snapshot, {
      periodId: 1,
      excludeHidden: false,
      window: WHOLE_DISCUSSION
    }).teams;
    const positions = toGraph(network);
    layOut(positions);
    host.network.set(network);
    host.positions.set(positions);
    host.metrics.set(analyseNetwork(network, !directed).nodes);
    host.directed.set(directed);
    host.labels.set(new Map(network.nodes.map((node) => [node.id, `Team ${node.id}`])));
    fixture.detectChanges();
  }

  /** A camera whose bound keeps every view, for the stubs that stand in for sigma. */
  function boundedCamera(): any {
    const camera = jasmine.createSpyObj('Camera', ['getState', 'validateState', 'setState']);
    camera.validateState.and.callFake((state: any) => state);
    return camera;
  }

  describe('drawing', () => {
    beforeEach(() => create());

    it('draws one line per pair with direction ignored, sized by the replies both ways', () => {
      draw();
      const sigma = jasmine.createSpyObj('Sigma', ['setGraph', 'kill', 'getCamera']);
      sigma.getCamera.and.returnValue(boundedCamera());
      canvas()['sigma'].kill();
      canvas()['sigma'] = sigma;
      host.directed.set(false);
      fixture.detectChanges();
      // One line per pair: 10 and 11 replied to each other once each, 12 replied to 10 once.
      const drawn = sigma.setGraph.calls.mostRecent().args[0];
      const lines = drawn.mapEdges((_: string, attributes: any, source: string, target: string) => [
        [source, target].sort().join('-'),
        attributes.type,
        attributes.label
      ]);
      expect(lines.sort()).toEqual([
        ['10-11', 'line', '2'],
        ['10-12', 'line', '1']
      ]);
      // Team 10 exchanged three replies, so it is drawn larger than with its two received.
      expect(drawn.getNodeAttribute('10', 'size')).toBeCloseTo(5 + 3 * Math.sqrt(3), 9);
    });

    it('rings the focused node and marks the frame as focused', () => {
      draw();
      host.focused.set(10);
      fixture.detectChanges();
      expect(frame().classList).toContain('focused');
      const graph = canvas()['sigma'].getGraph();
      expect(graph.getNodeAttribute('10', 'highlighted')).toBeTrue();
      expect(graph.getNodeAttribute('11', 'highlighted')).toBeFalse();
      host.focused.set(null);
      fixture.detectChanges();
      expect(frame().classList).not.toContain('focused');
    });

    it('tells the view which node was selected, and where in the frame', () => {
      draw();
      const graph: HTMLElement = fixture.nativeElement.querySelector('.graph');
      const canvasBox = graph.getBoundingClientRect();
      const frameBox = frame().getBoundingClientRect();
      canvas()['sigma'].emit('clickNode', { node: '10', event: { x: 40, y: 30 } });
      expect(host.nodeClicks).toEqual([
        {
          id: 10,
          x: canvasBox.left - frameBox.left + 40,
          y: canvasBox.top - frameBox.top + 30
        }
      ]);
    });

    it('tells the view which line was selected', () => {
      draw();
      const sigma = canvas()['sigma'];
      expect(sigma.getSetting('enableEdgeEvents')).toBeTrue();
      expect(sigma.getGraph().hasEdge('12>10')).toBeTrue();
      sigma.emit('clickEdge', { edge: '12>10' });
      expect(host.edgeClicks).toEqual([{ from: 12, to: 10 }]);
    });

    it('fits the drawing again whenever its container changes size, until it goes away', () => {
      let resized: ResizeObserverCallback;
      const observer = jasmine.createSpyObj('ResizeObserver', ['observe', 'disconnect']);
      spyOn(window, 'ResizeObserver').and.callFake(function (callback: ResizeObserverCallback) {
        resized = callback;
        return observer;
      } as any);
      fixture.detectChanges();
      draw();
      expect(observer.observe).toHaveBeenCalledWith(fixture.nativeElement.querySelector('.graph'));
      const sigma = jasmine.createSpyObj('Sigma', ['resize', 'refresh', 'kill', 'getCamera']);
      const camera = boundedCamera();
      sigma.getCamera.and.returnValue(camera);
      canvas()['sigma'].kill();
      canvas()['sigma'] = sigma;
      resized([], observer);
      expect(sigma.resize).toHaveBeenCalled();
      expect(camera.setState).toHaveBeenCalled();
      expect(sigma.refresh).toHaveBeenCalled();
      expect(observer.disconnect).not.toHaveBeenCalled();
      fixture.destroy();
      expect(observer.disconnect).toHaveBeenCalled();
    });
  });

  describe('without WebGL', () => {
    beforeEach(() => {
      getContext.and.callThrough();
      for (const type of ['webgl2', 'webgl', 'experimental-webgl']) {
        getContext.withArgs(type, jasmine.anything()).and.returnValue(null);
      }
      create();
    });

    function visible(selector: string): boolean {
      const element: HTMLElement = fixture.nativeElement.querySelector(selector);
      return element != null && element.getClientRects().length > 0;
    }

    it('says it cannot draw the network and keeps the export menu and its error', () => {
      draw();
      host.exportFailed.set(true);
      fixture.detectChanges();
      expect(canvas().renderFailed()).toBeTrue();
      expect(fixture.nativeElement.textContent).toContain('This browser cannot draw the network.');
      expect(visible('.graph')).toBeFalse();
      expect(button('zoom-in')).toBeNull();
      expect(button('fullscreen')).toBeNull();
      expect(visible('.graph-frame')).toBeTrue();
      expect(visible('.graph-controls .export-menu')).toBeTrue();
      expect(visible('.export-error')).toBeTrue();
    });
  });

  describe('graph controls', () => {
    beforeEach(() => create());

    function camera() {
      return jasmine.createSpyObj('Camera', ['animatedZoom', 'animatedUnzoom', 'animatedReset']);
    }

    it('zooms and brings the whole network back from the buttons', () => {
      draw();
      const spy = camera();
      canvas()['sigma']?.kill();
      canvas()['sigma'] = { getCamera: () => spy, kill: () => {} };
      button('zoom-in').click();
      button('zoom-out').click();
      button('reset-view').click();
      expect(spy.animatedZoom).toHaveBeenCalledTimes(1);
      expect(spy.animatedUnzoom).toHaveBeenCalledTimes(1);
      expect(spy.animatedReset).toHaveBeenCalledTimes(1);
      expect(button('zoom-in').getAttribute('aria-label')).toEqual('Zoom in');
      expect(button('reset-view').getAttribute('aria-label')).toEqual('Reset zoom and position');
    });

    it('keeps the camera inside the network and does not rotate it', () => {
      fixture.detectChanges();
      const graph = new DirectedGraph();
      graph.addNode('1', { x: 0, y: 0, size: 5 });
      graph.addNode('2', { x: 1, y: 1, size: 5 });
      const container = document.createElement('div');
      container.style.width = '200px';
      container.style.height = '200px';
      document.body.appendChild(container);
      try {
        const sigma = canvas()['createSigma'](graph, container);
        expect(sigma.getCamera().clean).toEqual(jasmine.any(Function));
        expect(sigma.getSetting('enableCameraRotation')).toBeFalse();
        const ratio = (value: number) => {
          sigma.getCamera().setState({ ratio: value });
          return sigma.getCamera().getState().ratio;
        };
        expect(ratio(0.001)).toEqual(0.1);
        expect(ratio(100)).toEqual(2);
        sigma.getCamera().setState({ x: 50, y: -50, ratio: 1 });
        const state = sigma.getCamera().getState();
        expect(Math.abs(state.x - 0.5)).toBeLessThan(1);
        expect(Math.abs(state.y - 0.5)).toBeLessThan(1);
        sigma.kill();
      } finally {
        container.remove();
      }
    });

    it('lets every node and its label be dragged clear of the edges and the zoom buttons when zoomed in', () => {
      fixture.detectChanges();
      const frame: HTMLElement = fixture.nativeElement.querySelector('.graph-frame');
      frame.classList.remove('invisible');
      // The width on the frame, as in the page, so that the zoom buttons sit over the canvas.
      frame.style.width = '400px';
      const container: HTMLElement = frame.querySelector('.graph');
      container.style.height = '300px';
      const graph = new DirectedGraph();
      graph.addNode('1', { x: 0, y: 0, size: 8, label: 'Team 1' });
      graph.addNode('2', { x: 10, y: 0, size: 8, label: 'A rather long team name' });
      graph.addNode('3', { x: 5, y: 10, size: 8, label: 'Team 3' });
      const sigma = canvas()['createSigma'](graph, container);
      try {
        const camera = sigma.getCamera();
        const canvasBox = container.getBoundingClientRect();
        const controls = frame.querySelector('.graph-controls').getBoundingClientRect();
        expect(controls.width).toBeGreaterThan(0);
        const { height } = sigma.getDimensions();
        const roomRight = controls.left - canvasBox.left - 8;
        expect(roomRight).toBeLessThan(canvasBox.width - 40);
        const measure = labelMeasurer(sigma);
        const extents = [
          [100, 0],
          [-100, 0],
          [0, 100],
          [0, -100]
        ].map(([x, y]) => {
          camera.setState({ ratio: 0.1, x: 0.5 + x, y: 0.5 + y });
          return drawnExtent(sigma, camera.getState(), measure);
        });
        const tolerance = 0.5;
        for (const extent of extents) {
          // Zoomed in this far the drawing is larger than the room, so it always covers it.
          expect(extent.left).toBeLessThanOrEqual(8 + tolerance);
          expect(extent.right).toBeGreaterThanOrEqual(roomRight - tolerance);
          expect(extent.top).toBeLessThanOrEqual(8 + tolerance);
          expect(extent.bottom).toBeGreaterThanOrEqual(height - 8 - tolerance);
        }
        // And dragged as far as it goes, each outermost disc and label comes wholly into view, the
        // one on the right beside the zoom buttons rather than under them.
        expect(Math.max(...extents.map((e) => e.left))).toBeCloseTo(8, 0);
        expect(Math.min(...extents.map((e) => e.right))).toBeCloseTo(roomRight, 0);
        expect(Math.max(...extents.map((e) => e.top))).toBeCloseTo(8, 0);
        expect(Math.min(...extents.map((e) => e.bottom))).toBeCloseTo(height - 8, 0);
      } finally {
        sigma.kill();
      }
    });

    it('opens on a view that its own bounds keep, so the first drag does not jump', () => {
      fixture.detectChanges();
      const frame: HTMLElement = fixture.nativeElement.querySelector('.graph-frame');
      frame.classList.remove('invisible');
      frame.style.width = '400px';
      const container: HTMLElement = frame.querySelector('.graph');
      container.style.height = '300px';
      const graph = new DirectedGraph();
      graph.addNode('1', { x: 0, y: 0, size: 8, label: 'Team 1' });
      graph.addNode('2', { x: 10, y: 0, size: 8, label: 'A rather long team name, wider still' });
      const sigma = canvas()['createSigma'](graph, container);
      try {
        const camera = sigma.getCamera();
        const initial = camera.getState();
        const kept = camera.validateState(initial);
        expect(Math.abs(kept.x - initial.x)).toBeLessThan(1e-9);
        expect(Math.abs(kept.y - initial.y)).toBeLessThan(1e-9);
      } finally {
        sigma.kill();
      }
    });

    it('lets a plain wheel scroll the page and zooms only with Ctrl or Command', fakeAsync(() => {
      draw();
      const graph: HTMLElement = fixture.nativeElement.querySelector('.graph');
      const reached = jasmine.createSpy('sigma wheel');
      graph.addEventListener('wheel', reached);
      graph.dispatchEvent(new WheelEvent('wheel', { deltaY: 100, bubbles: true }));
      fixture.detectChanges();
      expect(reached).not.toHaveBeenCalled();
      expect(fixture.nativeElement.querySelector('.wheel-hint')).not.toBeNull();
      graph.dispatchEvent(new WheelEvent('wheel', { deltaY: 100, bubbles: true, ctrlKey: true }));
      graph.dispatchEvent(new WheelEvent('wheel', { deltaY: 100, bubbles: true, metaKey: true }));
      expect(reached).toHaveBeenCalledTimes(2);
      tick(1500);
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.wheel-hint')).toBeNull();
      expect(frame()).not.toBeNull();
    }));

    it('opens the frame full screen and leaves it again, keeping the same button', fakeAsync(() => {
      draw();
      const request = spyOn(frame(), 'requestFullscreen').and.returnValue(Promise.resolve());
      const before = button('fullscreen');
      before.click();
      expect(request).toHaveBeenCalledTimes(1);
      const sigma = jasmine.createSpyObj('Sigma', ['resize', 'refresh', 'kill', 'getCamera']);
      sigma.getCamera.and.returnValue(boundedCamera());
      canvas()['sigma']?.kill();
      canvas()['sigma'] = sigma;
      spyOnProperty(document, 'fullscreenElement').and.returnValue(frame());
      const exit = spyOn(document, 'exitFullscreen').and.returnValue(Promise.resolve());
      document.dispatchEvent(new Event('fullscreenchange'));
      fixture.detectChanges();
      expect(sigma.resize).toHaveBeenCalled();
      expect(sigma.refresh).toHaveBeenCalled();
      // The view closes an open dialog, whose overlay moves with the frame.
      expect(host.fullscreenChanges).toEqual([true]);
      expect(button('fullscreen')).toBe(before);
      expect(button('fullscreen').getAttribute('aria-label')).toEqual('Exit full screen');
      button('fullscreen').click();
      expect(exit).toHaveBeenCalledTimes(1);
    }));

    it('does not fail when the browser refuses full screen', fakeAsync(() => {
      draw();
      spyOn(frame(), 'requestFullscreen').and.returnValue(Promise.reject(new TypeError('denied')));
      button('fullscreen').click();
      flush();
      expect(canvas().fullscreen()).toBeFalse();
    }));

    it('zooms with every wheel in full screen, and keeps the browser from zooming the page', () => {
      fixture.detectChanges();
      const event = (init: WheelEventInit) => {
        const wheel = new WheelEvent('wheel', { cancelable: true, ...init });
        spyOn(wheel, 'stopImmediatePropagation').and.callThrough();
        canvas()['onWheel'](wheel);
        return wheel;
      };
      const zoom = event({ ctrlKey: true });
      expect(zoom.defaultPrevented).toBeTrue();
      expect(zoom.stopImmediatePropagation).not.toHaveBeenCalled();
      const scroll = event({});
      expect(scroll.defaultPrevented).toBeFalse();
      expect(scroll.stopImmediatePropagation).toHaveBeenCalled();
      canvas()['fullscreenState'].set(true);
      const inFullscreen = event({});
      expect(inFullscreen.defaultPrevented).toBeTrue();
      expect(inFullscreen.stopImmediatePropagation).not.toHaveBeenCalled();
    });
  });
});
