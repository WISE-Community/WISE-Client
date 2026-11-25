import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HomeComponent } from './home.component';
import { ConfigService } from '../services/config.service';
import { provideHttpClient } from '@angular/common/http';
import { MockComponent, MockProviders } from 'ng-mocks';
import { CallToActionComponent } from '../modules/shared/call-to-action/call-to-action.component';
import { provideAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute } from '@angular/router';
import { UserService } from '../services/user.service';

describe('HomeComponent', () => {
  let component: HomeComponent;
  let fixture: ComponentFixture<HomeComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [HomeComponent],
      providers: [
        ConfigService,
        provideAnimations(),
        provideHttpClient(),
        MockProviders(ActivatedRoute, UserService)
      ]
    })
      .overrideComponent(HomeComponent, {
        remove: { imports: [CallToActionComponent] },
        add: { imports: [MockComponent(CallToActionComponent)] }
      })
      .compileComponents();
    fixture = TestBed.createComponent(HomeComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
