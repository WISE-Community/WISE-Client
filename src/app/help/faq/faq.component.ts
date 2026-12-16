import { Directive, OnInit } from '@angular/core';
import { Location } from '@angular/common';
import { ConfigService } from '../../services/config.service';
import { filter } from 'rxjs';

@Directive()
export abstract class FaqComponent implements OnInit {
  protected contextPath: string;

  constructor(
    private configService: ConfigService,
    private location: Location
  ) {
    this.configService
      .getConfig()
      .pipe(filter((config) => config != null))
      .subscribe((config) => {
        // include the locale base href (e.g. /es) so links stay in the current language
        this.contextPath = this.location.prepareExternalUrl(config.contextPath).replace(/\/$/, '');
      });
  }

  ngOnInit(): void {}

  ngAfterViewInit(): void {
    document.getElementsByTagName('app-help')[0]?.scrollIntoView();
  }
}
