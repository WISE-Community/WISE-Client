import {
  Component,
  ElementRef,
  EventEmitter,
  Input,
  Output,
  SimpleChanges,
  ViewChild,
  ViewEncapsulation
} from '@angular/core';
import { ConfigService } from '../../../services/configService';
import { getAvatarColorForWorkgroupId } from '../../../common/workgroup/workgroup';
import { CdkTextareaAutosize, TextFieldModule } from '@angular/cdk/text-field';
import { SaveTimeMessageComponent } from '../../../common/save-time-message/save-time-message.component';
import { RouterModule } from '@angular/router';
import { MatDividerModule } from '@angular/material/divider';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { FormsModule } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import {
  followReplyChain,
  indexPostsById,
  isReply,
  PostId,
  ReplyToSend,
  resolveDirectReplyTarget
} from '../domain/directReply';
import { buildReplyTree, collapsedReplyTree, ReplyTreeEntry } from '../domain/replyTree';
import { AuthorRequirement, authorsForSubmit, TeamMember } from '../domain/authorChoice';
import { AuthorPickerComponent } from '../author-picker/author-picker.component';
import { getHiddenPostIds, getHiddenReason, HiddenReason } from '../domain/visibility';

@Component({
  encapsulation: ViewEncapsulation.None,
  imports: [
    AuthorPickerComponent,
    CdkTextareaAutosize,
    CommonModule,
    FormsModule,
    MatButtonModule,
    MatCardModule,
    MatDividerModule,
    MatIconModule,
    MatTooltipModule,
    RouterModule,
    SaveTimeMessageComponent,
    TextFieldModule
  ],
  selector: 'class-response',
  styleUrl: 'class-response.component.scss',
  templateUrl: 'class-response.component.html'
})
export class ClassResponse {
  /** The reply box the student last typed in, which alone shows the author choice. */
  @Input() activeEditorId: PostId;
  protected authorRequiredFor: PostId = null;
  @Input() authorRequirement: AuthorRequirement = { kind: 'omit' };
  protected directReplyLabels: Map<PostId, string> = new Map();
  @Output() editorFocused = new EventEmitter<PostId>();
  @Output() expandChanged: EventEmitter<any> = new EventEmitter();
  protected expanded: boolean = false;
  protected hiddenReasons: Map<any, HiddenReason> = new Map();
  /** The reply an alert opened. A new object each time, so opening the same alert again refocuses it. */
  @Input() highlightedReply: { replyId: PostId };
  @Output() highlightCleared = new EventEmitter<void>();
  private initialized: boolean = false;
  protected inlineReplyTexts: Map<PostId, string> = new Map();
  @ViewChild('inlineReplyInput') private inlineReplyInput: ElementRef<HTMLTextAreaElement>;
  @Input() isDisabled: boolean;
  /** Levels of replies below the top-level post that students may create: 1 when flat. */
  @Input() maxReplyDepth: number = 1;
  @Input() mode: any;
  @Input() numReplies: number;
  protected repliesToShow: any[] = [];
  private replyButton: HTMLElement;
  private replyDepths: Map<any, number> = new Map();
  protected replyEntries: ReplyTreeEntry[] = [];
  protected replyTargetId: PostId = null;
  @Input() response: any;
  @Input() selectedAuthors: number[] = [];
  @Output() selectedAuthorsChange = new EventEmitter<number[]>();
  @Output() submitButtonClicked: any = new EventEmitter();
  private urlMatcher: any =
    /((http:\/\/www\.|https:\/\/www\.|http:\/\/|https:\/\/)?[a-z0-9]+([\-\.]{1}[a-z0-9]+)*\.[a-z]{2,5}(:[0-9]{1,5})?(\/.*)?)/g;

  constructor(
    private configService: ConfigService,
    private host: ElementRef<HTMLElement>
  ) {}

  ngOnInit(): void {
    this.injectLinksIntoResponse();
    this.injectLinksIntoReplies();
    if (this.hasAnyReply()) {
      this.showLastReply();
    }
    if (this.highlightedReply != null) {
      this.showHighlightedReply();
    }
    this.initialized = true;
  }

  /**
   * While grading a discussion that nests replies, the teacher sees every post, so each says
   * whether students see it. A flag can change on a post without the post being replaced, so this is
   * worked out again on every check.
   */
  ngDoCheck(): void {
    if (this.mode === 'grading' && this.maxReplyDepth > 1) {
      const posts = [this.response, ...this.response.replies];
      const hiddenPostIds = getHiddenPostIds(
        posts.map((post) => post.latestInappropriateFlagAnnotation)
      );
      this.hiddenReasons = new Map(
        posts.map((post) => [post, getHiddenReason(post, hiddenPostIds)])
      );
    }
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes.numReplies != null && !changes.numReplies.isFirstChange()) {
      this.expanded = true;
      this.injectLinksIntoReplies();
      this.showAllReplies();
    }
    if (changes.highlightedReply != null && this.highlightedReply != null && this.initialized) {
      this.showHighlightedReply();
    }
  }

  private showHighlightedReply(): void {
    const highlightedReply = this.highlightedReply;
    this.expandAndShowAllReplies();
    setTimeout(() => {
      if (highlightedReply === this.highlightedReply) {
        const reply = this.host.nativeElement.querySelector<HTMLElement>('.alert-reply');
        reply?.focus();
        reply?.scrollIntoView?.({ block: 'center' });
        this.expandChanged.emit();
      }
    });
  }

  private injectLinksIntoResponse(): void {
    this.response.studentData.responseTextHTML = this.injectLinks(
      this.response.studentData.response
    );
  }

  private injectLinksIntoReplies(): void {
    this.response.replies.forEach((replyComponentState: any): void => {
      replyComponentState.studentData.responseHTML = this.injectLinks(
        replyComponentState.studentData.response
      );
    });
  }

  private injectLinks(response: string): string {
    if (response == null) return '';
    return response.replace(this.urlMatcher, (match) => {
      let matchUrl = match;
      if (!match.startsWith('http')) {
        /*
         * The url does not begin with http so we will add // to the beginning of it so that the
         * browser treats the url as an absolute link and not a relative link. The browser will also
         * use the same protocol that the current page is loaded with (http or https).
         */
        matchUrl = '//' + match;
      }
      return `<a href="${matchUrl}" target="_blank">${match}</a>`;
    });
  }

  protected getAvatarColorForWorkgroupId(workgroupId: number): string {
    return getAvatarColorForWorkgroupId(workgroupId);
  }

  protected adjustClientSaveTime(time: any): number {
    return this.configService.convertToClientTimestamp(time);
  }

  /**
   * The box is emptied as the reply is sent, so a second Enter while the reply is saving finds
   * nothing to send.
   */
  protected replyEntered(event: KeyboardEvent, target: any = this.response): void {
    if (this.isEnterKeyEvent(event)) {
      event.preventDefault();
      const inline = target !== this.response;
      const text = inline ? this.inlineReplyTexts.get(target.id) : this.response.replyText;
      if (text && !authorsForSubmit(this.authorRequirement, this.selectedAuthors).ok) {
        this.authorRequiredFor = target.id;
      } else if (text) {
        this.authorRequiredFor = null;
        const reply: ReplyToSend = {
          text: text,
          threadRootId: this.response.id,
          authorUserIds: [...this.selectedAuthors]
        };
        if (inline) {
          reply.directReplyToId = target.id;
          this.inlineReplyTexts.delete(target.id);
          this.closeReply();
        } else {
          this.response.replyText = null;
        }
        this.expandAndShowAllReplies();
        this.submitButtonClicked.emit(reply);
      }
    }
  }

  protected get authorMembers(): TeamMember[] {
    return this.authorRequirement.kind === 'choose' ? this.authorRequirement.members : [];
  }

  protected isEnterKeyEvent(event: KeyboardEvent): boolean {
    return event.key === 'Enter' && !event.shiftKey && !event.isComposing && event.keyCode !== 229;
  }

  /**
   * A reply's depth is taken among all the thread's replies, so a collapsed thread never lets a
   * reply go deeper than allowed. Students are not sent replies their teacher hid, so a reply whose
   * chain breaks at a missing reply has no known depth and cannot be answered.
   */
  protected canReplyTo(reply: any): boolean {
    return (
      (this.mode === 'student' || this.mode === 'preview') &&
      !this.isDisabled &&
      (this.replyDepths.get(reply) ?? Infinity) < this.maxReplyDepth
    );
  }

  protected openReply(reply: any, button: HTMLElement): void {
    this.replyTargetId = reply.id;
    this.replyButton = button;
    setTimeout(() => this.inlineReplyInput?.nativeElement.focus());
  }

  protected closeReply(): void {
    this.replyTargetId = null;
    this.replyButton?.focus();
  }

  protected replyLabel(reply: any): string {
    return $localize`Reply to ${reply.usernames}:name:`;
  }

  protected toggleExpanded(): void {
    this.expanded = !this.expanded;
    if (this.expanded) {
      this.showAllReplies();
    } else {
      this.showLastReply();
    }
    setTimeout(() => this.expandChanged.emit(), 100);
  }

  private hasAnyReply(): boolean {
    return this.response.replies.length > 0;
  }

  private showLastReply(): void {
    if (this.response.replies.length > 0) {
      this.repliesToShow = [this.response.replies[this.response.replies.length - 1]];
    }
    this.updateReplyEntries();
  }

  private showAllReplies(): void {
    this.repliesToShow = this.response.replies;
    this.updateReplyEntries();
  }

  private expandAndShowAllReplies(): void {
    this.expanded = true;
    this.showAllReplies();
  }

  protected updateReplyEntries(): void {
    const replies = this.response.replies;
    const postsById = indexPostsById([this.response, ...replies]);
    this.replyDepths = new Map(
      replies.map((reply: any) => {
        const chain = followReplyChain(reply, postsById);
        return [reply, chain?.anchored ? chain.ancestors.length + 1 : Infinity];
      })
    );
    this.setDirectReplyLabels(postsById);
    if (this.expanded) {
      this.replyEntries = buildReplyTree(this.repliesToShow, postsById);
    } else {
      this.replyEntries =
        replies.length > 0
          ? collapsedReplyTree(buildReplyTree(replies, postsById), replies[replies.length - 1])
          : [];
    }
  }

  protected canNameReply(reply: any): boolean {
    return true;
  }

  /**
   * The name comes from the target's own `usernames`, which the discussion has already set under
   * its display policy, so an anonymous discussion stays anonymous here too.
   */
  private setDirectReplyLabels(postsById: Map<PostId, any>): void {
    this.directReplyLabels = new Map();
    for (const reply of this.response.replies) {
      const target = resolveDirectReplyTarget(reply, postsById);
      if (target.kind === 'resolved' && isReply(target.post)) {
        this.directReplyLabels.set(
          reply.id,
          this.canNameReply(target.post)
            ? $localize`Replying to @${target.post.usernames}:name:`
            : $localize`Replying to a comment not shown here`
        );
      } else if (target.kind === 'missingTarget') {
        // Grading one team loads only its own work, so a missing target need not have been hidden.
        this.directReplyLabels.set(
          reply.id,
          this.mode === 'grading'
            ? $localize`Replying to a comment not shown here`
            : $localize`The comment this replies to is no longer shown`
        );
      }
    }
  }
}
