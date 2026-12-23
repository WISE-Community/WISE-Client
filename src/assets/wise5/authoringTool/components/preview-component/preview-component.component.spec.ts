import { ApplicationRef, Component, OnDestroy } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Component as WISEComponent } from '../../../common/Component';
import { components } from '../../../components/Components';
import { PreviewComponentComponent } from './preview-component.component';

let destroyed = 0;
let failToCleanUp = false;

@Component({
  selector: 'stub-student',
  template: '<span class="stub">{{ component?.content?.id }}</span>'
})
class StubStudentComponent implements OnDestroy {
  component: WISEComponent;
  ngOnDestroy(): void {
    destroyed++;
  }
}

@Component({ selector: 'throwing-student', template: '<span class="thrower">shown</span>' })
class ThrowingStudentComponent implements OnDestroy {
  ngOnDestroy(): void {
    if (failToCleanUp) {
      throw new Error('cannot clean up');
    }
  }
}

function wiseComponent(id: string, type: string = 'Stub'): WISEComponent {
  return new WISEComponent({ id, type } as any, 'node1');
}

describe('PreviewComponentComponent', () => {
  beforeEach(() => {
    destroyed = 0;
    failToCleanUp = false;
    (components as any).Stub = { student: StubStudentComponent };
    (components as any).Thrower = { student: ThrowingStudentComponent };
    TestBed.configureTestingModule({ imports: [PreviewComponentComponent] });
  });

  afterEach(() => {
    delete (components as any).Stub;
    delete (components as any).Thrower;
  });

  it('destroys the previous component when the preview is rendered again', () => {
    const fixture = TestBed.createComponent(PreviewComponentComponent);
    fixture.componentRef.setInput('component', wiseComponent('a'));
    fixture.detectChanges();
    const destroyedBefore = destroyed;
    fixture.componentRef.setInput('component', wiseComponent('b'));
    fixture.detectChanges();
    expect(destroyed).toBe(destroyedBefore + 1);
  });

  it('renders the latest component without accumulating application views', () => {
    const appRef = TestBed.inject(ApplicationRef);
    const fixture = TestBed.createComponent(PreviewComponentComponent);
    fixture.componentRef.setInput('component', wiseComponent('a'));
    fixture.detectChanges();
    const viewCount = appRef.viewCount;
    for (const id of ['b', 'c', 'd']) {
      fixture.componentRef.setInput('component', wiseComponent(id));
      fixture.detectChanges();
      // The rendered component lives in the application's views, which only a tick refreshes.
      appRef.tick();
      expect(fixture.nativeElement.querySelector('.stub').textContent).toBe(id);
      expect(appRef.viewCount).toBe(viewCount);
    }
    fixture.destroy();
    expect(appRef.viewCount).toBe(viewCount - 1);
  });

  it('still renders the new component when the previous one fails to clean up', () => {
    const fixture = TestBed.createComponent(PreviewComponentComponent);
    fixture.componentRef.setInput('component', wiseComponent('a', 'Thrower'));
    fixture.detectChanges();
    failToCleanUp = true;
    fixture.componentRef.setInput('component', wiseComponent('b', 'Thrower'));
    expect(() => fixture.detectChanges()).toThrowError('cannot clean up');
    expect(fixture.nativeElement.querySelectorAll('.thrower').length).toBe(1);
    failToCleanUp = false;
  });

  it('destroys the current component with the preview', () => {
    const fixture = TestBed.createComponent(PreviewComponentComponent);
    fixture.componentRef.setInput('component', wiseComponent('a'));
    fixture.detectChanges();
    const destroyedBefore = destroyed;
    fixture.destroy();
    expect(destroyed).toBe(destroyedBefore + 1);
  });
});
