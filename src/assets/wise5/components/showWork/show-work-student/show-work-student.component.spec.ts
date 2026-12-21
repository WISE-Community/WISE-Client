import { components } from '../../Components';
import { ApplicationRef, Component, OnDestroy } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ShowWorkStudentComponent } from './show-work-student.component';
import { MockComponent, MockProviders } from 'ng-mocks';
import { OpenResponseShowWorkComponent } from '../../openResponse/open-response-show-work/open-response-show-work.component';
import { NodeService } from '../../../services/nodeService';
import { ProjectService } from '../../../services/projectService';
import { AnnotationService } from '../../../services/annotationService';
import { ConfigService } from '../../../../../app/services/config.service';
import { UserService } from '../../../../../app/services/user.service';

describe('ShowWorkStudentComponent', () => {
  let component: ShowWorkStudentComponent;
  let fixture: ComponentFixture<ShowWorkStudentComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MockComponent(OpenResponseShowWorkComponent), ShowWorkStudentComponent],
      providers: [
        MockProviders(AnnotationService, ConfigService, NodeService, ProjectService, UserService)
      ]
    }).compileComponents();
  });

  beforeEach(() => {
    fixture = TestBed.createComponent(ShowWorkStudentComponent);
    component = fixture.componentInstance;
    component.studentWork = { componentType: 'OpenResponse' };
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});

let destroyed = 0;

@Component({
  selector: 'stub-show-work',
  template: '<span class="stub">{{ componentState.id }}</span>'
})
class StubShowWorkComponent implements OnDestroy {
  componentState: any;
  ngOnDestroy(): void {
    destroyed++;
  }
}

describe('ShowWorkStudentComponent when the student work changes', () => {
  let fixture: ComponentFixture<ShowWorkStudentComponent>;

  beforeEach(() => {
    destroyed = 0;
    (components as any).Stub = { showWork: StubShowWorkComponent };
    TestBed.configureTestingModule({ imports: [ShowWorkStudentComponent] });
    fixture = TestBed.createComponent(ShowWorkStudentComponent);
    fixture.componentRef.setInput('studentWork', { componentType: 'Stub', id: 'a' });
    fixture.detectChanges();
  });

  afterEach(() => delete (components as any).Stub);

  it('destroys the previous component', () => {
    const destroyedBefore = destroyed;
    fixture.componentRef.setInput('studentWork', { componentType: 'Stub', id: 'b' });
    fixture.detectChanges();
    expect(destroyed).toBe(destroyedBefore + 1);
  });

  it('renders the latest work without accumulating application views', () => {
    const appRef = TestBed.inject(ApplicationRef);
    const viewCount = appRef.viewCount;
    for (const id of ['b', 'c', 'd']) {
      fixture.componentRef.setInput('studentWork', { componentType: 'Stub', id });
      fixture.detectChanges();
      appRef.tick();
      expect(fixture.nativeElement.querySelector('.stub').textContent).toBe(id);
      expect(appRef.viewCount).toBe(viewCount);
    }
  });
});
