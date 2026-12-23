import {
  ApplicationRef,
  Component,
  ComponentRef,
  ElementRef,
  EnvironmentInjector,
  EventEmitter,
  Input,
  Output,
  ViewChild,
  createComponent
} from '@angular/core';
import { Component as WISEComponent } from '../../../common/Component';
import { components } from '../../../components/Components';

@Component({
  selector: 'preview-component',
  template: '<div #component></div>'
})
export class PreviewComponentComponent {
  @Input() component: WISEComponent;
  @ViewChild('component') private componentElementRef: ElementRef;
  private componentRef: ComponentRef<WISEComponent>;
  private hostElement: HTMLElement;
  @Input() disabled: boolean;
  @Input() periodId: number;
  @Output() starterStateChangedEvent: EventEmitter<any> = new EventEmitter<any>();

  constructor(
    private applicationRef: ApplicationRef,
    private injector: EnvironmentInjector
  ) {}

  ngAfterViewInit(): void {
    this.renderComponent();
  }

  ngOnChanges(): void {
    if (this.componentElementRef != null) {
      this.renderComponent();
    }
  }

  ngOnDestroy(): void {
    this.componentRef?.destroy();
  }

  private renderComponent(): void {
    try {
      this.componentRef?.destroy();
    } finally {
      this.createComponentRef();
    }
  }

  private createComponentRef(): void {
    // Destroying a component removes its host element from the document, so each render needs its own.
    this.hostElement?.remove();
    this.hostElement = document.createElement('div');
    this.componentElementRef.nativeElement.appendChild(this.hostElement);
    this.componentRef = createComponent(components[this.component.content.type].student, {
      hostElement: this.hostElement,
      environmentInjector: this.injector
    });
    Object.assign(this.componentRef.instance, {
      component: this.component,
      mode: 'preview',
      periodId: this.periodId,
      isDisabled: this.disabled,
      starterStateChangedEvent: this.starterStateChangedEvent
    });
    this.applicationRef.attachView(this.componentRef.hostView);
  }
}
