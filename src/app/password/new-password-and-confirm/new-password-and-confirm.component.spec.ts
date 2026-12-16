import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormGroup } from '@angular/forms';
import { NewPasswordAndConfirmComponent } from './new-password-and-confirm.component';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { NewPasswordAndConfirmHarness } from './new-password-and-confirm.harness';
import { PasswordModule } from '../password.module';
import { PasswordErrors } from '../../domain/password/password-errors';
import { PasswordRequirementComponent } from '../password-requirement/password-requirement.component';
import { HarnessLoader } from '@angular/cdk/testing';

let component: NewPasswordAndConfirmComponent;
let fixture: ComponentFixture<NewPasswordAndConfirmComponent>;
let newPasswordAndConfirmHarness: NewPasswordAndConfirmHarness;
let rootLoader: HarnessLoader;

describe('NewPasswordAndConfirmComponent', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PasswordModule, NewPasswordAndConfirmComponent]
    }).compileComponents();
    fixture = TestBed.createComponent(NewPasswordAndConfirmComponent);
    component = fixture.componentInstance;
    component.formGroup = new FormGroup({});
    fixture.detectChanges();
    newPasswordAndConfirmHarness = await TestbedHarnessEnvironment.harnessForFixture(
      fixture,
      NewPasswordAndConfirmHarness
    );
    rootLoader = TestbedHarnessEnvironment.documentRootLoader(fixture);
  });
  newPasswordValidation();
  confirmPasswordValidation();
});

function newPasswordValidation() {
  passwordIsMissing();
  passwordIsValid();
  passwordErrorCases();
}

function passwordIsMissing(): void {
  describe.skip('password is missing', () => {
    it('shows password required error', async () => {
      await newPasswordAndConfirmHarness.setNewPassword('');
      expect(await newPasswordAndConfirmHarness.isNewPasswordRequiredErrorDisplayed()).toBe(true);
    });
  });
}

function passwordIsValid(): void {
  describe.skip('password is valid', () => {
    describe('password contains letters and numbers', () => {
      it('does not show any error', async () => {
        await setPasswordAndExpectNoErrors(PasswordRequirementComponent.VALID_PASSWORD);
      });
    });
    describe('password contains letters, numbers, and symbols', () => {
      it('does not show any error', async () => {
        await setPasswordAndExpectNoErrors(PasswordRequirementComponent.VALID_PASSWORD + '!$');
      });
    });
  });
}

async function setPasswordAndExpectNoErrors(password: string): Promise<void> {
  await newPasswordAndConfirmHarness.setNewPassword(password);
  expect(await newPasswordAndConfirmHarness.isNewPasswordRequiredErrorDisplayed()).toBe(false);
}

function passwordErrorCases(): void {
  const errorCases = [
    {
      descriptionText: 'missing a letter',
      password: PasswordRequirementComponent.INVALID_PASSWORD_MISSING_LETTER,
      expectedErrors: new PasswordErrors(true, false, false)
    },
    {
      descriptionText: 'missing a number',
      password: PasswordRequirementComponent.INVALID_PASSWORD_MISSING_NUMBER,
      expectedErrors: new PasswordErrors(false, true, false)
    },
    {
      descriptionText: 'too short',
      password: PasswordRequirementComponent.INVALID_PASSWORD_TOO_SHORT,
      expectedErrors: new PasswordErrors(false, false, true)
    }
  ];
  errorCases.forEach(({ descriptionText, password, expectedErrors }) => {
    describe.skip(`password is ${descriptionText}`, () => {
      beforeEach(async () => {
        await newPasswordAndConfirmHarness.setNewPassword(password);
      });
      it(`shows password is ${descriptionText} message`, async () => {
        await checkPasswordRequirements(expectedErrors);
      });
    });
  });
}

async function checkPasswordRequirements(passwordErrors: PasswordErrors): Promise<void> {
  expect(await newPasswordAndConfirmHarness.isMissingLetter(rootLoader)).toBe(
    passwordErrors.missingLetter
  );
  expect(await newPasswordAndConfirmHarness.isMissingNumber(rootLoader)).toBe(
    passwordErrors.missingNumber
  );
  expect(await newPasswordAndConfirmHarness.isTooShort(rootLoader)).toBe(passwordErrors.tooShort);
}

function confirmPasswordValidation() {
  describe.skip('passwords do not match', () => {
    it('shows password does not match error', async () => {
      await newPasswordAndConfirmHarness.setNewPassword('a');
      await newPasswordAndConfirmHarness.setConfirmNewPassword('b');
      expect(
        await newPasswordAndConfirmHarness.isConfirmNewPasswordDoesNotMatchErrorDisplayed()
      ).toBe(true);
    });
  });

  describe.skip('passwords match', () => {
    it('does not show any error', async () => {
      const password = PasswordRequirementComponent.VALID_PASSWORD;
      await newPasswordAndConfirmHarness.setNewPassword(password);
      await newPasswordAndConfirmHarness.setConfirmNewPassword(password);
      expect(
        await newPasswordAndConfirmHarness.isConfirmNewPasswordDoesNotMatchErrorDisplayed()
      ).toBe(false);
    });
  });
}
