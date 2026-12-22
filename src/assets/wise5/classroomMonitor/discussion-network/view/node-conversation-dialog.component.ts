import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { NodeConversation, NodeConversationItem } from '../analysis/edgeConversation';
import { NetworkUnit } from '../analysis/discussionNetwork';
import { ConversationExchangeComponent } from './conversation-exchange.component';

export interface NodeConversationData {
  id: number;
  label: string;
  unit: NetworkUnit;
  conversation: NodeConversation;
  /** Node labels, for naming each reply's two sides and the classmates in the list. */
  labels: Map<number, string>;
  authorLabels: Map<number, string>;
}

export type ConversationGrouping = 'direction' | 'other';

interface GroupOption {
  key: string;
  label: string;
  count: number;
}

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ConversationExchangeComponent, MatButtonModule, MatButtonToggleModule, MatDialogModule],
  selector: 'node-conversation-dialog',
  styleUrl: './node-conversation-dialog.component.scss',
  templateUrl: './node-conversation-dialog.component.html'
})
export class NodeConversationDialogComponent {
  protected readonly data = inject<NodeConversationData>(MAT_DIALOG_DATA);
  protected readonly grouping = signal<ConversationGrouping>('direction');
  protected readonly chosen = signal('all');

  protected readonly options = computed<GroupOption[]>(() => {
    const items = this.data.conversation.items;
    const all = { key: 'all', label: $localize`All replies`, count: items.length };
    if (this.grouping() === 'direction') {
      return [
        all,
        {
          key: 'out',
          label: $localize`Replies by ${this.data.label}:name:`,
          count: items.filter((item) => item.outgoing).length
        },
        {
          key: 'in',
          label: $localize`Replies to ${this.data.label}:name:`,
          count: items.filter((item) => item.incoming).length
        }
      ];
    }
    const others = this.data.conversation.others.map((other) => ({
      key: `other:${other}`,
      label: this.data.labels.get(other) ?? String(other),
      count: items.filter((item) => item.others.includes(other)).length
    }));
    others.sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
    return [all, ...others];
  });

  protected readonly shown = computed<NodeConversationItem[]>(() => {
    const items = this.data.conversation.items;
    const key = this.chosen();
    if (key === 'out') {
      return items.filter((item) => item.outgoing);
    } else if (key === 'in') {
      return items.filter((item) => item.incoming);
    } else if (key.startsWith('other:')) {
      const other = Number(key.slice('other:'.length));
      return items.filter((item) => item.others.includes(other));
    }
    return items;
  });

  protected setGrouping(grouping: ConversationGrouping): void {
    this.grouping.set(grouping);
    this.chosen.set('all');
  }
}
