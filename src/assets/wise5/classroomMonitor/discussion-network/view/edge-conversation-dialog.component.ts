import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { EdgeConversation } from '../analysis/edgeConversation';
import { ConversationExchangeComponent } from './conversation-exchange.component';

export interface EdgeConversationData {
  /** Labels of the two ends, a first: in a directed tie, the one that replied. */
  a: string;
  b: string;
  directed: boolean;
  conversation: EdgeConversation;
  /** Node labels, for naming each reply's two sides with direction ignored. */
  labels: Map<number, string>;
  authorLabels: Map<number, string>;
  /** Shown as a weight rather than a count when replies with several authors share it. */
  formattedWeight: string;
}

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ConversationExchangeComponent, MatButtonModule, MatDialogModule],
  selector: 'edge-conversation-dialog',
  styleUrl: './edge-conversation-dialog.component.scss',
  templateUrl: './edge-conversation-dialog.component.html'
})
export class EdgeConversationDialogComponent {
  protected readonly data = inject<EdgeConversationData>(MAT_DIALOG_DATA);
  protected readonly items = this.data.conversation.items;
  /** In the student network a reply with several authors gives each of its ties a share. */
  protected readonly shared = this.items.some((item) => item.share !== 1);
}
