import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { ConversationItem, ConversationPost } from '../analysis/edgeConversation';

/** One reply below the post it answered, as the conversation dialogs list them. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe],
  selector: 'conversation-exchange',
  styleUrl: './conversation-exchange.component.scss',
  templateUrl: './conversation-exchange.component.html'
})
export class ConversationExchangeComponent {
  readonly item = input.required<ConversationItem>();
  /** Node labels, for naming each side. */
  readonly labels = input.required<Map<number, string>>();
  readonly authorLabels = input.required<Map<number, string>>();
  /** Says who replied to whom, which the dialog's title does not when direction is ignored. */
  readonly showDirection = input(false);
  /** A share is a tie's, so it is left out where the replies of several ties are listed together. */
  readonly showShare = input(true);

  protected byline(post: ConversationPost, edgeEnds: number[]): string {
    return post?.authorIds.length > 0
      ? post.authorIds.map((id) => this.authorLabels().get(id)).join(', ')
      : this.names(edgeEnds);
  }

  protected names(ids: number[]): string {
    return ids.map((id) => this.labels().get(id) ?? String(id)).join(', ');
  }
}
