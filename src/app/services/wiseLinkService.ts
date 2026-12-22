import { Injectable, Injector } from '@angular/core';
import { createCustomElement } from '@angular/elements';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { replaceWiseLinksWithElements } from '../../assets/wise5/common/wise-link/wise-link';
import { WiseLinkComponent } from '../../assets/wise5/directives/wise-link/wise-link.component';
import { NodeService } from '../../assets/wise5/services/nodeService';
import { StudentDataService } from '../../assets/wise5/services/studentDataService';
import { scrollToElement, temporarilyHighlightElement } from '../../assets/wise5/common/dom/dom';

@Injectable()
export class WiseLinkService {
  constructor(
    private injector: Injector,
    private nodeService: NodeService,
    private sanitizer: DomSanitizer,
    private studentDataService: StudentDataService
  ) {}

  wiseLinkClickedEventName: string = 'wiselinkclicked';
  wiseLinkClickedHandler: any;
  wiseLinkCommunicatorId: string = 'wise-link-communicator';

  addWiseLinkClickedListener(): void {
    this.wiseLinkClickedHandler = this.createWiseLinkClickedHandler();
    this.getWiseLinkCommunicator().addEventListener(
      this.wiseLinkClickedEventName,
      this.wiseLinkClickedHandler
    );
  }

  private createWiseLinkClickedHandler(): any {
    return (event: CustomEvent) => {
      this.followLink(event.detail.nodeId, event.detail.componentId);
    };
  }

  removeWiseLinkClickedListener(): void {
    this.getWiseLinkCommunicator()?.removeEventListener(
      this.wiseLinkClickedEventName,
      this.wiseLinkClickedHandler
    );
  }

  private getWiseLinkCommunicator(): HTMLElement {
    return document.getElementById(this.wiseLinkCommunicatorId);
  }

  private followLink(nodeId: string, componentId: string = ''): void {
    if (nodeId === this.studentDataService.getCurrentNodeId()) {
      if (componentId !== '') {
        this.scrollToComponentAndHighlight(componentId);
      }
    } else {
      this.goToNode(nodeId, componentId);
    }
  }

  private scrollToComponentAndHighlight(componentId: string): void {
    const elementId = `component_${componentId}`;
    scrollToElement(elementId);
    temporarilyHighlightElement(elementId);
  }

  private goToNode(nodeId: string, componentId: string): void {
    if (componentId !== '') {
      const subscription = this.studentDataService.currentNodeChanged$.subscribe(() => {
        setTimeout(() => {
          this.scrollToComponentAndHighlight(componentId);
          subscription.unsubscribe();
        }, 500); // timeout attempts to ensure that new node has loaded before scroll+highlight
      });
    }
    this.nodeService.setCurrentNode(nodeId);
  }

  private registerWiseLinkElement(): void {
    if (!customElements.get('wise-link-element')) {
      customElements.define(
        'wise-link-element',
        createCustomElement(WiseLinkComponent, { injector: this.injector })
      );
    }
  }

  generateHtmlWithWiseLink(html: string): SafeHtml {
    this.registerWiseLinkElement();
    return this.sanitizer.bypassSecurityTrustHtml(replaceWiseLinksWithElements(html));
  }
}
