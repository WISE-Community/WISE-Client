import { DecimalPipe } from '@angular/common';
import { Component, computed, input } from '@angular/core';
import * as Highcharts from 'highcharts';
import { HighchartsChartModule } from 'highcharts-angular';
import { DiscussionNetwork, NetworkUnit } from '../analysis/discussionNetwork';
import { DiscussionScope } from '../analysis/replyEvents';
import {
  cumulativeGrowth,
  GrowthPoint,
  Quartiles,
  replyLatencies,
  threadStructure
} from '../analysis/timing';

/** Categorical slots 1 and 2 of the reference palette, in fixed order. */
const SERIES_COLORS = ['#2a78d6', '#eb6834'];
const GRID_COLOR = '#e6e6e3';
const TEXT_SECONDARY = '#52514e';

export interface LatencyRow {
  id: number;
  label: string;
  quartiles: Quartiles;
}

/**
 * The time side of the reply network within the chosen window: how soon replies came after the
 * post they answer, how large and deep threads grew, and how the network built up. Latency and
 * growth follow the unit shown; threads are the same in both units.
 */
@Component({
  imports: [DecimalPipe, HighchartsChartModule],
  selector: 'network-time',
  styleUrl: './network-time.component.scss',
  templateUrl: './network-time.component.html'
})
export class NetworkTimeComponent {
  readonly scope = input.required<DiscussionScope>();
  readonly network = input.required<DiscussionNetwork>();
  readonly unit = input.required<NetworkUnit>();
  readonly labels = input.required<Map<number, string>>();
  readonly undirected = input(false);

  protected readonly Highcharts: typeof Highcharts = Highcharts;
  protected readonly latency = computed(() => replyLatencies(this.scope(), this.unit()));
  protected readonly latencyRows = computed<LatencyRow[]>(() =>
    [...this.latency().byNode]
      .map(([id, quartiles]) => ({ id, label: this.labels().get(id) ?? String(id), quartiles }))
      .sort((a, b) => a.quartiles.median - b.quartiles.median || a.id - b.id)
  );
  protected readonly threads = computed(() => threadStructure(this.scope()));
  protected readonly growth = computed(() =>
    cumulativeGrowth(this.scope(), this.network(), this.undirected())
  );
  protected readonly replyChart = computed<Highcharts.Options>(() =>
    this.chart(
      [
        { name: $localize`Replies posted`, value: (p) => p.posted },
        { name: $localize`Replies drawn`, value: (p) => p.replies }
      ],
      { min: 0, allowDecimals: false }
    )
  );
  protected readonly participantChart = computed<Highcharts.Options>(() =>
    this.chart(
      [
        {
          name:
            this.unit() === 'team' ? $localize`Teams that posted` : $localize`Students who posted`,
          value: (p) => p.posters
        },
        {
          name:
            this.unit() === 'team' ? $localize`Teams with a tie` : $localize`Students with a tie`,
          value: (p) => p.tied
        }
      ],
      { min: 0, allowDecimals: false }
    )
  );
  protected readonly densityChart = computed<Highcharts.Options>(() =>
    this.chart(
      [
        { name: $localize`Density over the whole class`, value: (p) => p.density },
        { name: $localize`Density over those active so far`, value: (p) => p.activeDensity }
      ],
      { min: 0, max: 1, labels: { formatter: percentLabel } },
      true
    )
  );

  protected duration(ms: number): string {
    return formatDuration(ms);
  }

  private chart(
    series: { name: string; value: (point: GrowthPoint) => number | null }[],
    yAxis: Highcharts.YAxisOptions,
    percent = false
  ): Highcharts.Options {
    const points = this.growth().points;
    return {
      chart: {
        height: 240,
        animation: false,
        style: { fontFamily: 'Roboto,Helvetica Neue,sans-serif' },
        spacing: [8, 8, 8, 8]
      },
      credits: { enabled: false },
      title: { text: undefined },
      time: { useUTC: false },
      legend: { itemStyle: { color: TEXT_SECONDARY, fontWeight: 'normal' } },
      xAxis: {
        type: 'datetime',
        crosshair: { color: GRID_COLOR },
        lineColor: GRID_COLOR,
        tickColor: GRID_COLOR,
        // Numeric dates, since Highcharts' default labels are English month names.
        dateTimeLabelFormats: {
          minute: '%H:%M',
          hour: '%H:%M',
          day: '%m/%d',
          week: '%m/%d',
          month: '%Y/%m',
          year: '%Y'
        },
        labels: { style: { color: TEXT_SECONDARY } }
      },
      yAxis: {
        title: { text: undefined },
        gridLineColor: GRID_COLOR,
        ...yAxis,
        labels: { style: { color: TEXT_SECONDARY }, ...yAxis.labels }
      },
      tooltip: {
        shared: true,
        xDateFormat: '%Y-%m-%d %H:%M',
        pointFormatter: percent
          ? function () {
              return `<span style="color:${this.color}">●</span> ${this.series.name}: <b>${(this.y * 100).toFixed(1)}%</b><br/>`;
            }
          : undefined
      },
      plotOptions: {
        series: {
          step: 'left',
          animation: false,
          lineWidth: 2,
          marker: { enabled: false, radius: 4, states: { hover: { enabled: true } } },
          states: { hover: { lineWidthPlus: 0 } }
        }
      },
      series: series.map((entry, index) => ({
        type: 'line',
        name: entry.name,
        color: SERIES_COLORS[index],
        data: points.map((point) => [point.time, entry.value(point)])
      }))
    };
  }
}

function percentLabel(this: Highcharts.AxisLabelsFormatterContextObject): string {
  return `${Math.round(Number(this.value) * 100)}%`;
}

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export function formatDuration(ms: number): string {
  const totalMinutes = Math.round(ms / MINUTE);
  if (totalMinutes < 1) {
    return $localize`under a minute`;
  }
  if (totalMinutes < 60) {
    return $localize`${totalMinutes}:minutes: min`;
  }
  if (totalMinutes < DAY / MINUTE) {
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    return minutes === 0
      ? $localize`${hours}:hours: h`
      : $localize`${hours}:hours: h ${minutes}:minutes: min`;
  }
  const totalHours = Math.round(ms / HOUR);
  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;
  return hours === 0 ? $localize`${days}:days: d` : $localize`${days}:days: d ${hours}:hours: h`;
}
