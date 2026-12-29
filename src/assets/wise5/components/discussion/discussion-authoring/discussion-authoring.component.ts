import { Component, OnInit } from '@angular/core';
import { AbstractComponentAuthoring } from '../../../authoringTool/components/AbstractComponentAuthoring';
import { EditComponentPrompt } from '../../../../../app/authoring-tool/edit-component-prompt/edit-component-prompt.component';
import { FormsModule } from '@angular/forms';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatExpansionModule } from '@angular/material/expansion';
import {
  DEFAULT_MAX_REPLY_DEPTH,
  getMaxReplyDepth,
  MAX_MAX_REPLY_DEPTH,
  MIN_MAX_REPLY_DEPTH
} from '../domain/discussionSettings';

@Component({
  imports: [
    EditComponentPrompt,
    FormsModule,
    MatCheckboxModule,
    MatExpansionModule,
    MatFormFieldModule,
    MatInputModule
  ],
  styles: ['mat-checkbox { display: block; }'],
  templateUrl: 'discussion-authoring.component.html'
})
export class DiscussionAuthoring extends AbstractComponentAuthoring implements OnInit {
  protected readonly minMaxReplyDepth = MIN_MAX_REPLY_DEPTH;
  protected readonly maxMaxReplyDepth = MAX_MAX_REPLY_DEPTH;
  protected readonly defaultMaxReplyDepth = DEFAULT_MAX_REPLY_DEPTH;

  protected get maxReplyDepth(): number {
    return getMaxReplyDepth(this.componentContent);
  }

  protected replyToCommentChanged(enabled: boolean): void {
    if (enabled && !Number.isInteger(this.componentContent.maxReplyDepth)) {
      this.componentContent.maxReplyDepth = DEFAULT_MAX_REPLY_DEPTH;
    }
    this.componentChanged();
  }

  /**
   * Saved clamped, so the JSON holds what students get. The field is reset as well, since a typed
   * value that clamps to the stored one leaves the binding unchanged.
   */
  protected maxReplyDepthChanged(input: HTMLInputElement): void {
    const depth = Math.round(Number(input.value));
    this.componentContent.maxReplyDepth =
      input.value !== '' && Number.isFinite(depth)
        ? Math.min(MAX_MAX_REPLY_DEPTH, Math.max(MIN_MAX_REPLY_DEPTH, depth))
        : DEFAULT_MAX_REPLY_DEPTH;
    input.value = String(this.componentContent.maxReplyDepth);
    this.componentChanged();
  }

  override ngOnInit(): void {
    super.ngOnInit();
    if (!this.componentContent.teacher) {
      this.componentContent.teacher = {
        presentation: {
          prompt: this.componentContent.presentation?.prompt || ''
        }
      };
    } else if (!this.componentContent.teacher.presentation) {
      this.componentContent.teacher.presentation = {
        prompt: this.componentContent.presentation?.prompt || ''
      };
    }
  }
}
