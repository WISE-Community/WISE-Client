import { Component, ElementRef, Input, OnInit, QueryList, ViewChildren } from '@angular/core';
import { Subscription } from 'rxjs';
import { TeacherDataService } from '../../../services/teacherDataService';
import { TeacherProjectService } from '../../../services/teacherProjectService';
import { ComponentServiceLookupService } from '../../../services/componentServiceLookupService';
import { Node } from '../../../common/Node';
import { ComponentContent } from '../../../common/ComponentContent';
import { scrollToTopOfPage, temporarilyHighlightElement } from '../../../common/dom/dom';
import { CdkDragDrop, CdkDragMove, DragDropModule, moveItemInArray } from '@angular/cdk/drag-drop';
import { TeacherNodeService } from '../../../services/teacherNodeService';
import { DeleteTranslationsService } from '../../../services/deleteTranslationsService';
import { AddComponentComponent } from '../add-component/add-component.component';
import { EditNodeTitleComponent } from '../edit-node-title/edit-node-title.component';
import { FormsModule } from '@angular/forms';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatDividerModule } from '@angular/material/divider';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { TeacherNodeIconComponent } from '../../teacher-node-icon/teacher-node-icon.component';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatMenuModule } from '@angular/material/menu';
import { CopyTranslationsService } from '../../../services/copyTranslationsService';
import { CommonModule } from '@angular/common';
import { ComponentAuthoringComponent } from '../../components/component-authoring.component';
import { VisibilityConstraintIconComponent } from '../../components/visibility-constraint-icon/visibility-constraint-icon.component';
import { EditNodeAdvancedButtonComponent } from '../../components/edit-node-advanced-button/edit-node-advanced-button.component';
import { ComponentInfoService } from '../../../services/componentInfoService';

interface Point {
  x: number;
  y: number;
}

interface DropTarget {
  index: number;
  after: boolean;
  vertical: boolean;
}

@Component({
  imports: [
    AddComponentComponent,
    CommonModule,
    ComponentAuthoringComponent,
    DragDropModule,
    EditNodeAdvancedButtonComponent,
    EditNodeTitleComponent,
    FormsModule,
    MatButtonModule,
    MatCardModule,
    MatCheckboxModule,
    MatDividerModule,
    MatIconModule,
    MatInputModule,
    MatMenuModule,
    MatTooltipModule,
    TeacherNodeIconComponent,
    VisibilityConstraintIconComponent
  ],
  styleUrl: './node-authoring.component.scss',
  templateUrl: './node-authoring.component.html'
})
export class NodeAuthoringComponent implements OnInit {
  private readonly allowedWidths = [25, 33, 50, 67, 75, 100];
  private readonly bookmarkTag = '!important';
  @ViewChildren('column') private columnElements: QueryList<ElementRef<HTMLElement>>;
  components: ComponentContent[] = [];
  protected dropTarget: DropTarget = null;
  protected resizingComponentId: string = null;
  private resizeOffset: number;
  private widthBeforeResize: number;
  protected isGroupNode: boolean;
  protected node: Node;
  private nodeJson: any;
  @Input() nodeId?: string;
  private subscriptions: Subscription = new Subscription();

  constructor(
    private componentInfoService: ComponentInfoService,
    private componentServiceLookupService: ComponentServiceLookupService,
    private copyTranslationsService: CopyTranslationsService,
    private nodeService: TeacherNodeService,
    private projectService: TeacherProjectService,
    private dataService: TeacherDataService,
    private deleteTranslationsService: DeleteTranslationsService
  ) {}

  ngOnInit(): void {
    this.setup(this.nodeId);
    this.dataService.setCurrentNodeByNodeId(this.nodeId);
    this.subscribeToShowSubmitButtonValueChanges();
    this.subscribeToNodeChanges();
    this.subscribeToCurrentNodeChanged();
  }

  private setup(nodeId: string): void {
    this.nodeId = nodeId;
    this.node = this.projectService.getNode(this.nodeId);
    this.isGroupNode = this.projectService.isGroupNode(this.nodeId);
    this.nodeJson = this.projectService.getNodeById(this.nodeId);
    this.components = this.projectService.getComponents(this.nodeId);

    if (history.state.newComponents && history.state.newComponents.length > 0) {
      this.highlightComponents(history.state.newComponents);
    } else {
      scrollToTopOfPage();
    }
  }

  ngOnDestroy(): void {
    this.subscriptions.unsubscribe();
  }

  private subscribeToShowSubmitButtonValueChanges(): void {
    this.subscriptions.add(
      this.nodeService.componentShowSubmitButtonValueChanged$.subscribe(({ showSubmitButton }) => {
        if (showSubmitButton) {
          this.nodeJson.showSaveButton = false;
          this.nodeJson.showSubmitButton = false;
          this.setShowSaveButtonForAllComponents(this.nodeJson, true);
        } else {
          if (this.projectService.doesAnyComponentInNodeShowSubmitButton(this.nodeJson.id)) {
            this.setShowSaveButtonForAllComponents(this.nodeJson, true);
          } else {
            this.nodeJson.showSaveButton = true;
            this.nodeJson.showSubmitButton = false;
            this.setShowSaveButtonForAllComponents(this.nodeJson, false);
          }
        }
        this.authoringViewNodeChanged();
      })
    );
  }

  private subscribeToNodeChanges(): void {
    this.subscriptions.add(
      this.projectService.nodeChanged$.subscribe((doParseProject) => {
        this.authoringViewNodeChanged(doParseProject);
      })
    );
  }

  private subscribeToCurrentNodeChanged(): void {
    this.subscriptions.add(
      this.dataService.currentNodeChanged$.subscribe(({ currentNode }) => {
        if (currentNode != null) {
          this.setup(currentNode.id);
        }
      })
    );
  }

  protected hideAllComponentSaveButtons(): void {
    for (const component of this.components) {
      const service = this.componentServiceLookupService.getService(component.type);
      if (service.componentUsesSaveButton()) {
        component.showSaveButton = false;
      }
    }
  }

  /**
   * The node has changed in the authoring view
   * @param parseProject whether to parse the whole project to recalculate
   * significant changes such as branch paths
   */
  protected authoringViewNodeChanged(parseProject = false): any {
    if (parseProject) {
      this.projectService.parseProject();
    }
    return this.projectService.saveProject();
  }

  protected hasBookmark(component: ComponentContent): boolean {
    return component.tags?.includes(this.bookmarkTag) ?? false;
  }

  protected toggleBookmark(component: ComponentContent): void {
    if (this.hasBookmark(component)) {
      component.tags = component.tags.filter((tag) => tag !== this.bookmarkTag);
    } else {
      component.tags = [...(component.tags ?? []), this.bookmarkTag];
    }
    this.projectService.saveProject();
  }

  protected copyComponent(component: ComponentContent): void {
    const newComponents = this.node.copyComponents([component.id], component.id);
    this.projectService.saveProject();
    this.copyTranslationsService.tryCopyComponents(this.node, newComponents);
    this.highlightComponents(newComponents);
  }

  protected deleteComponent(
    event: any,
    componentNumber: number,
    component: ComponentContent
  ): void {
    event.stopPropagation();
    if (
      confirm(
        $localize`Are you sure you want to delete this activity?\n\n${componentNumber}. ${component.type}`
      )
    ) {
      this.deleteComponentsOnServer([this.node.deleteComponent(component.id)]);
    }
  }

  private deleteComponentsOnServer(components: ComponentContent[]): void {
    this.checkIfNeedToShowNodeSaveOrNodeSubmitButtons();
    this.projectService.saveProject().then(() => {
      this.deleteTranslationsService.tryDeleteComponents(components);
    });
  }

  private checkIfNeedToShowNodeSaveOrNodeSubmitButtons(): void {
    if (!this.projectService.doesAnyComponentInNodeShowSubmitButton(this.nodeId)) {
      if (this.hasComponentsWithWork()) {
        this.nodeJson.showSaveButton = true;
        this.nodeJson.showSubmitButton = false;
        this.hideAllComponentSaveButtons();
      } else {
        this.nodeJson.showSaveButton = false;
        this.nodeJson.showSubmitButton = false;
      }
    }
  }

  private hasComponentsWithWork(): boolean {
    return this.node.components.some((component) =>
      this.componentServiceLookupService.getService(component.type).componentHasWork(component)
    );
  }

  private isElementInViewport(element: HTMLElement): boolean {
    const rect = element.getBoundingClientRect();
    return (
      rect.top >= -100 &&
      rect.bottom <= (window.innerHeight || document.documentElement.clientHeight) + 100
    );
  }

  /**
   * Temporarily highlight the specified components
   * @param components an array of components to highlight
   */
  protected highlightComponents(components: any = []): void {
    // wait for the UI to update and then highlight the first component
    setTimeout(() => {
      if (components.length > 0) {
        const element = document.getElementById(components[0].id);
        if (element && !this.isElementInViewport(element)) {
          element.scrollIntoView();
        }
        components.forEach((component) => temporarilyHighlightElement(component.id));
      }
    }, 100);
  }

  protected getComponentTypeIcon(componentType: string): string {
    return this.componentInfoService.getInfo(componentType).getIcon();
  }

  protected getComponentTypeLabel(componentType: string): string {
    return this.componentInfoService.getInfo(componentType).getLabel();
  }

  protected hasVisibilityConstraint(component: ComponentContent): boolean {
    return component.constraints?.length > 0;
  }

  private setShowSaveButtonForAllComponents(node: Node, showSaveButton: boolean): void {
    node.components
      .filter((component) =>
        this.componentServiceLookupService.getService(component.type).componentUsesSaveButton()
      )
      .forEach((component) => (component.showSaveButton = showSaveButton));
  }

  /**
   * Whether the activity after this one sits beside it in the same row (instead of wrapping below),
   * using the same wrapping as the layout: a row holds activities until their widths pass 100%.
   */
  protected isNextActivityBeside(index: number): boolean {
    if (index >= this.components.length - 1) {
      return false;
    }
    let rowWidth = 0;
    for (let i = 0; i <= index; i++) {
      const width = this.components[i].componentWidth ?? 100;
      rowWidth = rowWidth + width > 100 ? width : rowWidth + width;
    }
    return rowWidth + (this.components[index + 1].componentWidth ?? 100) <= 100;
  }

  protected onDragMoved(event: CdkDragMove, draggedIndex: number): void {
    this.dropTarget = this.getDropTarget(
      event.pointerPosition,
      draggedIndex,
      event.source.getPlaceholderElement()
    );
  }

  protected dropComponent(event: CdkDragDrop<ComponentContent[]>): void {
    const target = this.dropTarget;
    this.dropTarget = null;
    if (target == null) {
      return;
    }
    let newIndex = target.after ? target.index + 1 : target.index;
    if (event.previousIndex < newIndex) {
      newIndex--;
    }
    if (newIndex !== event.previousIndex) {
      this.moveComponent(event.previousIndex, newIndex);
    }
  }

  protected getDropIndicatorClass(index: number): string {
    if (this.dropTarget?.index !== index) {
      return null;
    }
    if (this.dropTarget.vertical) {
      return this.dropTarget.after ? 'drop-bottom' : 'drop-top';
    }
    return this.dropTarget.after ? 'drop-right' : 'drop-left';
  }

  /**
   * Decide where a dragged activity would land: before or after the activity under the pointer,
   * switching sides once the pointer passes that activity's midpoint.
   */
  private getDropTarget(point: Point, draggedIndex: number, placeholder: HTMLElement): DropTarget {
    if (this.isInside(point, placeholder.getBoundingClientRect())) {
      return null;
    }
    const columns = this.columnElements
      .toArray()
      .map((ref, index) => ({ index, rect: ref.nativeElement.getBoundingClientRect() }))
      .filter((column) => column.index !== draggedIndex && column.rect.width > 0);
    if (columns.length === 0) {
      return null;
    }
    const sameRow = columns.filter(
      (column) => point.y >= column.rect.top && point.y <= column.rect.bottom
    );
    const candidates = sameRow.length > 0 ? sameRow : columns;
    const target = candidates.reduce((closest, column) =>
      this.distanceToRect(point, column.rect) < this.distanceToRect(point, closest.rect)
        ? column
        : closest
    );
    const rowWidth = placeholder.parentElement.getBoundingClientRect().width;
    const vertical = target.rect.width > rowWidth * 0.9;
    const after = vertical
      ? point.y > target.rect.top + target.rect.height / 2
      : point.x > target.rect.left + target.rect.width / 2;
    return { index: target.index, after, vertical };
  }

  private isInside(point: Point, rect: DOMRect): boolean {
    return (
      point.x >= rect.left && point.x <= rect.right && point.y >= rect.top && point.y <= rect.bottom
    );
  }

  private distanceToRect(point: Point, rect: DOMRect): number {
    const dx = Math.max(rect.left - point.x, 0, point.x - rect.right);
    const dy = Math.max(rect.top - point.y, 0, point.y - rect.bottom);
    return Math.hypot(dx, dy);
  }

  protected moveComponent(
    previousIndex: number,
    currentIndex: number,
    scroll: boolean = false
  ): void {
    moveItemInArray(this.components, previousIndex, currentIndex);
    if (scroll) {
      this.highlightComponents([this.components[currentIndex]]);
    }
    this.projectService.saveProject();
  }

  protected startResize(
    event: PointerEvent,
    component: ComponentContent,
    column: HTMLElement
  ): void {
    event.preventDefault();
    event.stopPropagation();
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    this.resizingComponentId = component.id;
    this.resizeOffset = column.getBoundingClientRect().right - event.clientX;
    this.widthBeforeResize = component.componentWidth ?? 100;
  }

  protected resize(event: PointerEvent, component: ComponentContent, column: HTMLElement): void {
    if (this.resizingComponentId !== component.id) {
      return;
    }
    const rowWidth = column.parentElement.getBoundingClientRect().width;
    const columnLeft = column.getBoundingClientRect().left;
    const percent = ((event.clientX + this.resizeOffset - columnLeft) / rowWidth) * 100;
    component.componentWidth = this.snapToAllowedWidth(percent);
  }

  protected endResize(event: PointerEvent, component: ComponentContent): void {
    if (this.resizingComponentId !== component.id) {
      return;
    }
    (event.currentTarget as HTMLElement).releasePointerCapture(event.pointerId);
    this.resizingComponentId = null;
    if ((component.componentWidth ?? 100) !== this.widthBeforeResize) {
      this.projectService.saveProject();
    }
  }

  private snapToAllowedWidth(percent: number): number {
    return this.allowedWidths.reduce((closest, width) =>
      Math.abs(width - percent) < Math.abs(closest - percent) ? width : closest
    );
  }
}
