import { MatDialog, MatDialogRef } from '@angular/material/dialog';
import { Subject } from 'rxjs';
import { DialogData } from '../../domain/dialogData';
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

  it('should close without warning for valid pending edits', () => {
    const dialogRef = createDialogRef();
    service.updateDraft('{"title":"valid"}');

    service.requestClose(dialogRef);

    expect(dialog.open).not.toHaveBeenCalled();
    expect(dialogRef.close).toHaveBeenCalled();
  });

  it('should check the latest JSON text on Escape and stay when the author declines', () => {
    const dialogRef = createDialogRef();
    const keydownEvents = new Subject<KeyboardEvent>();
    dialogRef.keydownEvents.and.returnValue(keydownEvents.asObservable());
    service.updateDraft('{"title":"valid"}');
    service.updateDraft('{"title":');
    const subscription = service.watchDialogDismissal(dialogRef);

    keydownEvents.next(new KeyboardEvent('keydown', { key: 'Escape' }));

    const dialogData = dialog.open.calls.mostRecent().args[1].data as DialogData;
    expect(dialogData.cancelButtonText).toBe('Stay');
    expect(dialogData.confirmButtonText).toBe('Leave');
    confirmation.next(false);

    expect(dialog.open).toHaveBeenCalledTimes(1);
    expect(dialogRef.close).not.toHaveBeenCalled();
    subscription.unsubscribe();
  });

  it('should ask before closing from a backdrop click and close when the author confirms', () => {
    const dialogRef = createDialogRef();
    const backdropClicks = new Subject<MouseEvent>();
    dialogRef.backdropClick.and.returnValue(backdropClicks.asObservable());
    service.updateDraft('{"title":');
    const subscription = service.watchDialogDismissal(dialogRef);

    backdropClicks.next(new MouseEvent('click'));
    confirmation.next(true);

    expect(dialog.open).toHaveBeenCalledTimes(1);
    expect(dialogRef.close).toHaveBeenCalled();
    let canNavigate: boolean;
    service.confirmNavigation().subscribe((result) => (canNavigate = result));
    expect(canNavigate).toBeTrue();
    subscription.unsubscribe();
  });

  it('should block navigation when the author chooses to continue editing', () => {
    service.updateDraft('{"title":');
    let canNavigate: boolean;

    service.confirmNavigation().subscribe((result) => (canNavigate = result));
    confirmation.next(false);

    expect(canNavigate).toBeFalse();
  });

  it('should close the editor and allow navigation when the author discards the invalid draft', () => {
    const dialogRef = createDialogRef();
    service.updateDraft('{"title":');
    const subscription = service.watchDialogDismissal(dialogRef);
    let canNavigate: boolean;

    service.confirmNavigation().subscribe((result) => (canNavigate = result));
    confirmation.next(true);

    expect(canNavigate).toBeTrue();
    expect(dialogRef.close).toHaveBeenCalled();
    service.confirmNavigation().subscribe((result) => (canNavigate = result));
    expect(canNavigate).toBeTrue();
    subscription.unsubscribe();
  });

  function createDialogRef(): jasmine.SpyObj<MatDialogRef<unknown>> {
    const dialogRef = jasmine.createSpyObj<MatDialogRef<unknown>>('dialogRef', [
      'close',
      'keydownEvents',
      'backdropClick'
    ]);
    dialogRef.keydownEvents.and.returnValue(new Subject<KeyboardEvent>().asObservable());
    dialogRef.backdropClick.and.returnValue(new Subject<MouseEvent>().asObservable());
    return dialogRef;
  }
});
