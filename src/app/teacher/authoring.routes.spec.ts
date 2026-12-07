import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  NavigationCancel,
  NavigationEnd,
  NavigationError,
  provideRouter,
  Router,
  RouterOutlet,
  Routes,
  withRouterConfig
} from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { filter, firstValueFrom } from 'rxjs';
import { SideMenuComponent } from '../../assets/wise5/common/side-menu/side-menu.component';
import { NotificationService } from '../../assets/wise5/services/notificationService';
import { ProjectAuthoringCanDeactivateGuard } from '../../assets/wise5/authoringTool/project-authoring-parent/project-authoring-can-deactivate.guard';
import { authoringRoutes } from './authoring.routes';

@Component({ imports: [RouterOutlet], template: '<router-outlet />' })
class AuthoringParentStubComponent {}

@Component({ template: '' })
class AuthoringPageStubComponent {}

@Component({
  imports: [RouterOutlet, SideMenuComponent],
  template: '<side-menu [views]="views" /><router-outlet />'
})
class AuthoringShellStubComponent {
  views = [
    { route: ['unit', 1, 'info'], name: 'Unit Info', icon: 'info', type: 'primary', active: true }
  ];
}

describe('authoring routes', () => {
  let router: Router;
  let notificationService: jasmine.SpyObj<NotificationService>;

  beforeEach(async () => {
    const unitRoute = authoringRoutes[0].children.find((route) => route.path === 'unit/:unitId');
    const advancedRoute = unitRoute.children.find((route) => route.path === 'advanced');
    const routes: Routes = [
      {
        ...unitRoute,
        loadComponent: undefined,
        component: AuthoringParentStubComponent,
        resolve: undefined,
        children: [
          { ...advancedRoute, loadComponent: undefined, component: AuthoringPageStubComponent },
          { path: 'info', component: AuthoringPageStubComponent },
          { path: '', component: AuthoringPageStubComponent }
        ]
      },
      { path: 'home', component: AuthoringPageStubComponent }
    ];
    notificationService = jasmine.createSpyObj('NotificationService', [
      'hasInvalidJSONEditors',
      'confirmLeavingInvalidJSON'
    ]);
    notificationService.hasInvalidJSONEditors.and.returnValue(true);
    notificationService.confirmLeavingInvalidJSON.and.returnValue(false);
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        ProjectAuthoringCanDeactivateGuard,
        { provide: NotificationService, useValue: notificationService }
      ]
    });

    router = TestBed.inject(Router);
    await RouterTestingHarness.create('/unit/1/advanced');
  });

  for (const destination of ['/unit/1', '/unit/1/info']) {
    it(`stays in advanced authoring when leaving for ${destination} is declined`, async () => {
      expect(await router.navigateByUrl(destination)).toBe(false);
      expect(router.url).toBe('/unit/1/advanced');
      expect(notificationService.confirmLeavingInvalidJSON).toHaveBeenCalledTimes(1);
    });
  }

  it('prompts once when leaving the unit altogether', async () => {
    notificationService.confirmLeavingInvalidJSON.and.returnValue(true);

    expect(await router.navigateByUrl('/home')).toBe(true);
    expect(notificationService.confirmLeavingInvalidJSON).toHaveBeenCalledTimes(1);
  });

  it('allows leaving advanced authoring when the user confirms', async () => {
    notificationService.confirmLeavingInvalidJSON.and.returnValue(true);

    expect(await router.navigateByUrl('/unit/1/info')).toBe(true);
    expect(notificationService.confirmLeavingInvalidJSON).toHaveBeenCalledTimes(1);
  });

  it('allows leaving advanced authoring when there is no invalid JSON', async () => {
    notificationService.hasInvalidJSONEditors.and.returnValue(false);

    expect(await router.navigateByUrl('/unit/1/info')).toBe(true);
    expect(notificationService.confirmLeavingInvalidJSON).not.toHaveBeenCalled();
  });
});

describe('authoring sidebar navigation', () => {
  let router: Router;
  let harness: RouterTestingHarness;
  let notification: NotificationService;
  let confirm: jasmine.Spy;
  let editor: object;

  beforeEach(async () => {
    const unitRoute = authoringRoutes[0].children.find((route) => route.path === 'unit/:unitId');
    const advancedRoute = unitRoute.children.find((route) => route.path === 'advanced');
    notification = new NotificationService(null, null, null, null, null);
    editor = {};
    notification.setJSONEditorValidity(editor, false);
    confirm = spyOn(window, 'confirm').and.returnValue(true);
    TestBed.configureTestingModule({
      providers: [
        provideRouter(
          [
            {
              path: 'edit',
              providers: [{ provide: NotificationService, useValue: notification }],
              children: [
                {
                  ...authoringRoutes[0],
                  loadComponent: undefined,
                  component: AuthoringShellStubComponent,
                  resolve: undefined,
                  children: [
                    {
                      ...unitRoute,
                      loadComponent: undefined,
                      component: AuthoringParentStubComponent,
                      resolve: undefined,
                      children: [
                        {
                          ...advancedRoute,
                          loadComponent: undefined,
                          component: AuthoringPageStubComponent
                        },
                        { path: 'info', component: AuthoringPageStubComponent }
                      ]
                    }
                  ]
                }
              ]
            }
          ],
          withRouterConfig({ resolveNavigationPromiseOnError: true })
        )
      ]
    });
    router = TestBed.inject(Router);
    harness = await RouterTestingHarness.create('/edit/unit/1/advanced');
  });

  async function clickInfoSidebarButton() {
    const navigation = firstValueFrom(
      router.events.pipe(
        filter(
          (event) =>
            event instanceof NavigationEnd ||
            event instanceof NavigationCancel ||
            event instanceof NavigationError
        )
      )
    );
    harness.fixture.nativeElement.querySelector('side-menu button').click();
    return navigation;
  }

  it('confirms when leaving invalid JSON with route-scoped authoring services', async () => {
    const result = await clickInfoSidebarButton();
    expect(result instanceof NavigationEnd).toBe(true);
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(router.url).toBe('/edit/unit/1/info');
  });

  it('stays on the page when the confirmation is declined', async () => {
    confirm.and.returnValue(false);
    const result = await clickInfoSidebarButton();
    expect(result instanceof NavigationCancel).toBe(true);
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(router.url).toBe('/edit/unit/1/advanced');
  });

  it('leaves without confirmation when JSON is valid', async () => {
    notification.clearJSONEditorValidity(editor);
    const result = await clickInfoSidebarButton();
    expect(result instanceof NavigationEnd).toBe(true);
    expect(confirm).not.toHaveBeenCalled();
    expect(router.url).toBe('/edit/unit/1/info');
  });
});
