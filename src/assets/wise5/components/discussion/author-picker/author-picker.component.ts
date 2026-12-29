import { Component, EventEmitter, Input, Output } from '@angular/core';
import { MatChipListboxChange, MatChipsModule } from '@angular/material/chips';
import { TeamMember } from '../domain/authorChoice';

/**
 * Shown beside each place a team can post, so the authors that will be recorded are always in
 * view and can be changed where the student is typing.
 */
@Component({
  imports: [MatChipsModule],
  selector: 'discussion-author-picker',
  template: `
    <div class="flex flex-wrap items-center gap-x-2 mat-caption">
      <span i18n>Written by</span>
      <mat-chip-listbox
        multiple
        aria-label="Who wrote this post"
        i18n-aria-label
        [value]="selected"
        (change)="changed($event)"
      >
        @for (member of members; track member.id) {
          <mat-chip-option [value]="member.id">{{ member.name }}</mat-chip-option>
        }
      </mat-chip-listbox>
    </div>
    @if (showRequired && selected.length === 0) {
      <div class="mat-caption text-red-700" role="alert" i18n>
        Choose who wrote this before sending it.
      </div>
    }
  `
})
export class AuthorPickerComponent {
  @Input() members: TeamMember[] = [];
  @Input() selected: number[] = [];
  @Input() showRequired: boolean = false;
  @Output() selectedChange = new EventEmitter<number[]>();

  protected changed(event: MatChipListboxChange): void {
    this.selectedChange.emit([...(event.value ?? [])]);
  }
}
