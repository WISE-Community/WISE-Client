import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule, MatMenuPanel } from '@angular/material/menu';
import { MatTooltipModule } from '@angular/material/tooltip';
import { NetworkAnalysis } from '../graph/networkGraph';
import { definitionLabel, TableHeader } from './table-headers';
import { TapTooltipDirective } from './tap-tooltip.directive';
import { columnLabel, columnTitle, ExtraColumn, NetworkRow } from './networkView';

/**
 * The node table of the network on screen, one row per team or student, whose name opens the view's
 * menu for that node; with hub or authority shown, why they read n/a when they do.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DecimalPipe, MatIconModule, MatMenuModule, MatTooltipModule, TapTooltipDirective],
  selector: 'network-table',
  styleUrl: './network-table.component.scss',
  templateUrl: './network-table.component.html'
})
export class NetworkTableComponent {
  readonly rows = input.required<NetworkRow[]>();
  readonly headers = input.required<TableHeader[]>();
  /** The figures the teacher added, after the ones always shown. */
  readonly columns = input<ExtraColumn[]>([]);
  readonly directed = input(true);
  readonly hits = input<NetworkAnalysis['hits']>(null);
  readonly selected = input<number>(null);
  /** Opened from a node's name with that node's id and the name's button. */
  readonly nodeMenu = input.required<MatMenuPanel>();

  /** Hub and authority columns show n/a for every node when the scores are not reported. */
  protected readonly hitsShown = computed(() =>
    this.columns().some((column) => column.key === 'hub' || column.key === 'authority')
  );
  protected readonly definitionLabel = definitionLabel;
  protected readonly columnLabel = columnLabel;
  protected readonly columnTitle = columnTitle;
}
