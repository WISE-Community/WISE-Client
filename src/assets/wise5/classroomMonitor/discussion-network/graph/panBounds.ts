import type Sigma from 'sigma';
import type { CameraState } from 'sigma/types';

/** Space kept clear of the drawing on each side of the canvas, in pixels. */
export interface ViewMargins {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/** Where the drawing reaches on screen for one camera state: discs and labels, not centres. */
export interface DrawnExtent {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/**
 * Sigma's own pan boundaries hold the node centres to the canvas, so once the network is zoomed
 * past the frame the outermost node can only be dragged until its centre touches the edge, and half
 * of its disc and all of a label drawn beyond it stay cut off; at the top right, the zoom buttons
 * over the canvas hide such a node entirely. This bounds the camera by what is drawn instead, inside
 * margins that leave room for the buttons.
 *
 * The rule per axis is sigma's: a drawing wider than the room may be dragged until either edge of it
 * reaches the matching margin and no further, so nothing is out of reach and the network cannot be
 * dragged off screen; a narrower one stays entirely inside the margins.
 */
export function boundCameraByDrawing(
  sigma: Sigma,
  state: CameraState,
  margins: ViewMargins,
  measureLabel: (label: string) => number
): CameraState {
  const extent = drawnExtent(sigma, state, measureLabel);
  if (extent == null) {
    return state;
  }
  const { width, height } = sigma.getDimensions();
  const dx = overflow(extent.left, extent.right, margins.left, width - margins.right);
  const dy = overflow(extent.top, extent.bottom, margins.top, height - margins.bottom);
  if (dx === 0 && dy === 0) {
    return state;
  }
  // The camera moves in framed graph coordinates; moving it by the image of (dx, dy) moves the
  // drawing by (-dx, -dy) on screen.
  const origin = sigma.viewportToFramedGraph({ x: 0, y: 0 }, { cameraState: state });
  const moved = sigma.viewportToFramedGraph({ x: dx, y: dy }, { cameraState: state });
  return { ...state, x: state.x + moved.x - origin.x, y: state.y + moved.y - origin.y };
}

/**
 * How far the drawing must move back, in pixels, along one axis: positive when it must move towards
 * the start of the axis, negative towards its end, zero when it may stay.
 */
export function overflow(start: number, end: number, roomStart: number, roomEnd: number): number {
  if (end - start >= roomEnd - roomStart) {
    if (end < roomEnd) {
      return end - roomEnd;
    }
    if (start > roomStart) {
      return start - roomStart;
    }
  } else {
    if (end > roomEnd) {
      return end - roomEnd;
    }
    if (start < roomStart) {
      return start - roomStart;
    }
  }
  return 0;
}

/**
 * Label widths in pixels, in the font sigma draws node labels with, each measured once. Without a
 * 2D context, as in a browser that cannot draw at all, a label counts as no wider than its disc.
 */
export function labelMeasurer(sigma: Sigma): (label: string) => number {
  const context = document.createElement('canvas').getContext('2d');
  if (context == null) {
    return () => 0;
  }
  context.font = `${sigma.getSetting('labelWeight')} ${sigma.getSetting('labelSize')}px ${sigma.getSetting('labelFont')}`;
  const widths = new Map<string, number>();
  return (label) => {
    let width = widths.get(label);
    if (width == null) {
      width = context.measureText(label).width;
      widths.set(label, width);
    }
    return width;
  };
}

/**
 * Every node's disc, and its label, which sigma draws to the right of the disc, placed for the given
 * camera state. Undefined before sigma has placed any node.
 *
 * The camera never rotates here, but the map from framed graph to screen is affine whatever it is,
 * so three points of it place every node without building the matrix once per node.
 */
export function drawnExtent(
  sigma: Sigma,
  state: CameraState,
  measureLabel: (label: string) => number
): DrawnExtent | undefined {
  const at = (x: number, y: number) =>
    sigma.framedGraphToViewport({ x, y }, { cameraState: state });
  const o = at(0, 0);
  const ex = at(1, 0);
  const ey = at(0, 1);
  const labelOffset = 3;
  const labelSize: number = sigma.getSetting('labelSize');
  let extent: DrawnExtent;
  sigma.getGraph().forEachNode((node) => {
    const data = sigma.getNodeDisplayData(node);
    if (data == null || data.hidden) {
      return;
    }
    const x = o.x + data.x * (ex.x - o.x) + data.y * (ey.x - o.x);
    const y = o.y + data.x * (ex.y - o.y) + data.y * (ey.y - o.y);
    const radius = sigma.scaleSize(data.size, state.ratio);
    const label = data.label ? labelOffset + measureLabel(data.label) : 0;
    const halfHeight = Math.max(radius, data.label ? labelSize / 2 : 0);
    const left = x - radius;
    const right = x + radius + label;
    const top = y - halfHeight;
    const bottom = y + halfHeight;
    if (extent == null) {
      extent = { left, right, top, bottom };
    } else {
      extent.left = Math.min(extent.left, left);
      extent.right = Math.max(extent.right, right);
      extent.top = Math.min(extent.top, top);
      extent.bottom = Math.max(extent.bottom, bottom);
    }
  });
  return extent;
}
