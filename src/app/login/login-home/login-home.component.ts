import { Component, OnInit, ViewChild } from '@angular/core';
import { Location } from '@angular/common';
import { Router, ActivatedRoute, RouterLink } from '@angular/router';
import { UserService } from '../../services/user.service';
import { ConfigService } from '../../services/config.service';
import { RecaptchaV3Module, ReCaptchaV3Service } from 'ng-recaptcha-2';
import { lastValueFrom } from 'rxjs';
import { MatCard, MatCardContent } from '@angular/material/card';
import { FormsModule } from '@angular/forms';
import { MatFormField, MatLabel, MatError } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MatButton } from '@angular/material/button';
import { MatProgressBar } from '@angular/material/progress-bar';
import { MatDivider } from '@angular/material/divider';

@Component({
  imports: [
    MatCard,
    MatCardContent,
    FormsModule,
    MatFormField,
    MatLabel,
    MatInput,
    MatError,
    MatButton,
    MatProgressBar,
    MatDivider,
    RouterLink,
    RecaptchaV3Module
  ],
  selector: 'app-login-home',
  styleUrl: './login-home.component.scss',
  templateUrl: './login-home.component.html'
})
export class LoginHomeComponent implements OnInit {
  accessCode: string = '';
  credentials: any = { username: '', password: '', recaptchaResponse: null };
  protected googleAuthenticationEnabled: boolean = false;
  isRecaptchaEnabled: boolean = false;
  isLoginDisabled: boolean = false;
  isRecaptchaVerificationFailed: boolean = false;
  isReLoginDueToErrorSavingData: boolean;
  protected microsoftAuthenticationEnabled: boolean;
  passwordError: boolean = false;
  processing: boolean = false;
  @ViewChild('recaptchaRef', { static: false }) recaptchaRef: any;
  protected showSocialLogin: boolean;

  constructor(
    private configService: ConfigService,
    private location: Location,
    private router: Router,
    private route: ActivatedRoute,
    private recaptchaV3Service: ReCaptchaV3Service,
    private userService: UserService
  ) {}

  ngOnInit(): void {
    this.configService.getConfig().subscribe((config) => {
      if (config != null) {
        this.googleAuthenticationEnabled = config.googleClientId != '';
        this.microsoftAuthenticationEnabled = config.microsoftClientId != '';
      }
      if (this.userService.isSignedIn()) {
        this.router.navigateByUrl(this.getRedirectUrl(''));
      }
      this.showSocialLogin =
        this.googleAuthenticationEnabled || this.microsoftAuthenticationEnabled;
    });
    this.route.params.subscribe((params) => {
      if (params['username'] != null) {
        this.credentials.username = params['username'];
        this.showSocialLogin = false;
      }
    });
    this.route.queryParams.subscribe((params) => {
      if (params['username'] != null) {
        this.credentials.username = params['username'];
      }
      if (params['accessCode'] != null) {
        this.accessCode = params['accessCode'];
      }
      this.isLoginDisabled = params['loginDisabled'] === 'true';
    });
    this.isReLoginDueToErrorSavingData = this.isRedirectToAppRoutes();
    this.isRecaptchaEnabled = this.configService.isRecaptchaEnabled();
  }

  private isRedirectToAppRoutes(): boolean {
    const regExp = RegExp('/student/unit|/teacher/manage|/teacher/edit');
    return regExp.test(this.getRedirectUrl(''));
  }

  async login(): Promise<void> {
    this.processing = true;
    this.passwordError = false;
    this.isLoginDisabled = false;
    if (this.isRecaptchaEnabled) {
      this.credentials.recaptchaResponse = await lastValueFrom(
        this.recaptchaV3Service.execute('importantAction')
      );
    }
    this.userService.authenticate(this.credentials, (response: any) => {
      if (this.userService.isAuthenticated) {
        this.router.navigateByUrl(this.getRedirectUrl(''));
      } else {
        this.processing = false;
        this.credentials.password = '';
        if (response.isRecaptchaVerificationFailed) {
          this.isRecaptchaVerificationFailed = true;
        } else if (response.isLoginDisabled) {
          this.isLoginDisabled = true;
        } else {
          this.passwordError = true;
        }
      }
    });
  }

  public socialSignIn(socialPlatform: string) {
    window.location.href = this.getRedirectUrl(socialPlatform);
  }

  recaptchaResolved(recaptchaResponse) {
    this.credentials.recaptchaResponse = recaptchaResponse;
  }

  getRedirectUrl(social: string): string {
    let redirectUrl = '';
    if (social === 'google') {
      redirectUrl = `/oauth2/authorization/google?redirectUrl=${this.getSocialRedirectUrl()}`;
    } else if (social === 'microsoft') {
      redirectUrl = `/oauth2/authorization/microsoft?redirectUrl=${this.getSocialRedirectUrl()}`;
    } else {
      redirectUrl = this.userService.getRedirectUrl();
    }
    if (this.accessCode !== '') {
      redirectUrl = this.appendAccessCodeParameter(redirectUrl);
    }
    return redirectUrl;
  }

  // the server redirects after social sign-in, so send it the locale base href (e.g. /es)
  private getSocialRedirectUrl(): string {
    return this.location.prepareExternalUrl(this.userService.getRedirectUrl());
  }

  private appendAccessCodeParameter(url: string): string {
    return `${url}${url.includes('?') ? '&' : '?'}accessCode=${this.accessCode}`;
  }
}
