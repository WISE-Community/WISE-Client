import { MatDialog, MatDialogRef } from '@angular/material/dialog';
import { Subject } from 'rxjs';
import { DialogWithConfirmComponent } from '../../../assets/wise5/directives/dialog-with-confirm/dialog-with-confirm.component';
import { ComponentJsonExitGuardService } from './component-json-exit-guard.service';

describe('ComponentJsonExitGuardService', () => {
  let service: ComponentJsonExitGuardService;
  let dialog: jasmine.SpyObj<MatDialog>;
  let confirmation: Subject<boolean | undefined>;
  let confirmationRef: jasmine.SpyObj<MatDialogRef<DialogWithConfirmComponent>>;

  beforeEach(() => {
    dialog = jasmine.createSpyObj<MatDialog>('MatDialog', ['open']);
    confirmation = new Subject<boolean | undefined>();
    confirmationRef = jasmine.createSpyObj<MatDialogRef<DialogWithConfirmComponent>>(
      'confirmationRef',
      ['afterClosed']
    );
    confirmationRef.afterClosed.and.returnValue(confirmation.asObservable());
    dialog.open.and.returnValue(confirmationRef);
    service = new ComponentJsonExitGuardService(dialog);
  });

  it('should check the latest JSON text on close', () => {
    const { dialogRef, keydownEvents } = createDialogRef();
    service.updateDraft('{"title":"valid"}');
    service.updateDraft('{"title":');
    const subscription = service.watchDialogDismissal(dialogRef);

    keydownEvents.next(new KeyboardEvent('keydown', { key: 'Escape' }));

    expect(dialog.open).toHaveBeenCalledTimes(1);
    expect(dialogRef.close).not.toHaveBeenCalled();
    subscription.unsubscribe();
  });

  it('should stay open when the author declines a close', () => {
    const { dialogRef, keydownEvents } = createDialogRef();
    service.updateDraft('{"title":');
    const subscription = service.watchDialogDismissal(dialogRef);

    keydownEvents.next(new KeyboardEvent('keydown', { key: 'Escape' }));
    confirmation.next(false);

    expect(dialog.open).toHaveBeenCalledTimes(1);
    expect(dialogRef.close).not.toHaveBeenCalled();
    subscription.unsubscribe();
  });

  it('should close when the author confirms a close', () => {
    const { dialogRef, keydownEvents } = createDialogRef();
    service.updateDraft('{"title":');
    const subscription = service.watchDialogDismissal(dialogRef);

    keydownEvents.next(new KeyboardEvent('keydown', { key: 'Escape' }));
    confirmation.next(true);

    expect(dialog.open).toHaveBeenCalledTimes(1);
    expect(dialogRef.close).toHaveBeenCalled();
    subscription.unsubscribe();
  });

  it('should block navigation when the author chooses to continue editing', () => {
    service.updateDraft('{"title":');
    let canNavigate: boolean;

    service.confirmNavigation().subscribe((result) => (canNavigate = result));
    confirmation.next(false);

    expect(canNavigate).toBeFalse();
  });

  it('should allow navigation when the author discards the invalid draft', () => {
    service.updateDraft('{"title":');
    let canNavigate: boolean;

    service.confirmNavigation().subscribe((result) => (canNavigate = result));
    confirmation.next(true);

    expect(canNavigate).toBeTrue();
  });

  function createDialogRef(): {
    dialogRef: jasmine.SpyObj<MatDialogRef<unknown>>;
    keydownEvents: Subject<KeyboardEvent>;
  } {
    const keydownEvents = new Subject<KeyboardEvent>();
    const dialogRef = jasmine.createSpyObj<MatDialogRef<unknown>>('dialogRef', [
      'close',
      'keydownEvents',
      'backdropClick'
    ]);
    dialogRef.keydownEvents.and.returnValue(keydownEvents.asObservable());
    dialogRef.backdropClick.and.returnValue(new Subject<MouseEvent>().asObservable());
    return { dialogRef, keydownEvents };
  }
});
