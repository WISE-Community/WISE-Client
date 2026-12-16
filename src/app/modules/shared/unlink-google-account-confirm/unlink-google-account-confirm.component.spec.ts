import { ComponentFixture, TestBed } from '@angular/core/testing';
import { UnlinkGoogleAccountConfirmComponent } from './unlink-google-account-confirm.component';

let component: UnlinkGoogleAccountConfirmComponent;
let fixture: ComponentFixture<UnlinkGoogleAccountConfirmComponent>;

describe('UnlinkGoogleAccountConfirmComponent', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [UnlinkGoogleAccountConfirmComponent]
    });
    fixture = TestBed.createComponent(UnlinkGoogleAccountConfirmComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  continue_closeAllDialogsAndOpenChangePasswordDialog();
});

function continue_closeAllDialogsAndOpenChangePasswordDialog() {
  it('continue() should closeAllDialogs and open a new dialog to edit password', () => {
    const closeAllDialogSpy = vi.spyOn(component.dialog, 'closeAll').mockImplementation(() => {});
    const openDialogSpy = vi.spyOn(component.dialog, 'open').mockReturnValue(null);
    component.continue();
    expect(closeAllDialogSpy).toHaveBeenCalled();
    expect(openDialogSpy).toHaveBeenCalled();
  });
}
