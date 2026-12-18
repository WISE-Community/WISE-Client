import { Injectable } from '@angular/core';
import { MatDialog, MatDialogRef } from '@angular/material/dialog';
import { Observable, Subscription, finalize, map, of, tap } from 'rxjs';
import { isValidJSONString } from '../../../assets/wise5/common/string/string';
import { DialogWithConfirmComponent } from '../../../assets/wise5/directives/dialog-with-confirm/dialog-with-confirm.component';

@Injectable({ providedIn: 'root' })
export class ComponentJsonExitGuardService {
  private draft?: string;
  private dialogRef?: MatDialogRef<unknown>;
  private pendingCloseConfirmation: boolean = false;

  constructor(private dialog: MatDialog) {}

  updateDraft(json: string): void {
    this.draft = json;
  }

  clearDraft(): void {
    this.draft = undefined;
  }

  watchDialogDismissal(dialogRef: MatDialogRef<unknown>): Subscription {
    this.dialogRef = dialogRef;
    const subscription = new Subscription(() => {
      this.dialogRef = undefined;
    });
    subscription.add(
      dialogRef.keydownEvents().subscribe((event) => this.handleKeydown(dialogRef, event))
    );
    subscription.add(dialogRef.backdropClick().subscribe(() => this.requestClose(dialogRef)));
    return subscription;
  }

  private handleKeydown(dialogRef: MatDialogRef<unknown>, event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      this.requestClose(dialogRef);
    }
  }

  requestClose(dialogRef: MatDialogRef<unknown>): void {
    if (!this.hasInvalidDraft()) {
      dialogRef.close();
      return;
    }
    if (this.pendingCloseConfirmation) {
      return;
    }

    this.pendingCloseConfirmation = true;
    this.confirmClose(dialogRef);
  }

  private confirmClose(dialogRef: MatDialogRef<unknown>): void {
    this.confirmDiscardInvalidDraft()
      .pipe(
        finalize(() => {
          this.pendingCloseConfirmation = false;
        })
      )
      .subscribe((shouldLeave) => {
        if (shouldLeave) {
          dialogRef.close();
        }
      });
  }

  confirmDiscardInvalidDraft(): Observable<boolean> {
    if (!this.hasInvalidDraft()) {
      return of(true);
    }

    return this.confirmLeave().pipe(
      tap((shouldLeave) => {
        if (shouldLeave) {
          this.clearInvalidDraft();
        }
      })
    );
  }

  private confirmLeave(): Observable<boolean> {
    return this.dialog
      .open(DialogWithConfirmComponent, {
        data: {
          title: $localize`Invalid JSON`,
          content: $localize`The JSON is invalid. If you leave, your unsaved changes will be lost.`,
          cancelButtonText: $localize`Stay`,
          confirmButtonText: $localize`Leave`
        }
      })
      .afterClosed()
      .pipe(map((shouldLeave) => shouldLeave === true));
  }

  private clearInvalidDraft(): void {
    if (this.hasInvalidDraft()) {
      this.clearDraft();
    }
  }

  confirmNavigation(): Observable<boolean> {
    if (!this.hasInvalidDraft()) {
      return of(true);
    }

    return this.confirmDiscardInvalidDraft().pipe(
      tap((shouldLeave) => {
        if (shouldLeave) {
          this.dialogRef?.close();
        }
      })
    );
  }

  private hasInvalidDraft(): boolean {
    return this.draft != null && !isValidJSONString(this.draft);
  }
}
