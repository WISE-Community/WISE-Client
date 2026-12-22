import {
  drawDiscNodeHover,
  NodeHoverDrawingFunction,
  NodeLabelDrawingFunction
} from 'sigma/rendering';

/**
 * Up to this many nodes, about a class of teams, every label is drawn, since sigma would otherwise
 * leave out crowded ones. Beyond it the labels of neighbours would overlap, so sigma thins them, and
 * zooming in brings them back.
 */
export const ALL_LABELS_UP_TO_NODES = 30;

const HALO_COLOR = 'rgba(255, 255, 255, 0.85)';
const HALO_WIDTH = 3;

/**
 * Sigma's own label, with a white outline drawn first, so a label that crosses a line or a disc
 * stays readable. Placement is unchanged, to the right of the disc, which panBounds.ts relies on.
 */
export const drawLabelWithHalo: NodeLabelDrawingFunction = (context, data, settings) => {
  if (!data.label) {
    return;
  }
  const size = settings.labelSize;
  context.font = `${settings.labelWeight} ${size}px ${settings.labelFont}`;
  const x = data.x + data.size + 3;
  const y = data.y + size / 3;
  context.lineJoin = 'round';
  context.lineWidth = HALO_WIDTH;
  context.strokeStyle = HALO_COLOR;
  context.strokeText(data.label, x, y);
  const { attribute, color } = settings.labelColor;
  context.fillStyle =
    (attribute ? ((data as Record<string, unknown>)[attribute] as string) : null) ||
    color ||
    '#000';
  context.fillText(data.label, x, y);
};

/** The ring round the focused node: red, so it reads as a state rather than a community colour. */
export const FOCUS_COLOR = '#d32f2f';
const FOCUS_RING_WIDTH = 3;

/**
 * Sigma's hover box for a hovered node; the focused node, which the view marks as highlighted, gets
 * a red ring and its usual label instead, so it stands out without covering its neighbours.
 */
export const drawNodeHoverOrFocus: NodeHoverDrawingFunction = (context, data, settings) => {
  if (!data.highlighted) {
    drawDiscNodeHover(context, data, settings);
    return;
  }
  context.beginPath();
  context.arc(data.x, data.y, data.size + 2 + FOCUS_RING_WIDTH / 2, 0, Math.PI * 2);
  context.lineWidth = FOCUS_RING_WIDTH;
  context.strokeStyle = FOCUS_COLOR;
  context.stroke();
  drawLabelWithHalo(context, data, settings);
};
