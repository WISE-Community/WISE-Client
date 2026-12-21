import { Component, Input, OnInit, Signal, WritableSignal, computed, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatIconModule } from '@angular/material/icon';
import { FormsModule } from '@angular/forms';
import { ProjectAuthoringLessonComponent } from '../project-authoring-lesson/project-authoring-lesson.component';
import { ProjectAuthoringStepComponent } from '../project-authoring-step/project-authoring-step.component';
import { AddLessonButtonComponent } from '../add-lesson-button/add-lesson-button.component';
import { DeleteNodeService } from '../../services/deleteNodeService';
import { TeacherProjectService } from '../../services/teacherProjectService';
import { TeacherDataService } from '../../services/teacherDataService';
import { Subscription } from 'rxjs';
import { scrollToElement, temporarilyHighlightElement } from '../../common/dom/dom';
import { ActivatedRoute, Router } from '@angular/router';
import { SelectNodeEvent } from '../domain/select-node-event';
import { NodeTypeSelected } from '../domain/node-type-selected';
import { ExpandEvent } from '../domain/expand-event';
import { DeleteTranslationsService } from '../../services/deleteTranslationsService';
import { ComponentContent } from '../../common/ComponentContent';
import { copy } from '../../common/object/object';
import { MatSlideToggle } from '@angular/material/slide-toggle';
import { CdkDrag, CdkDragDrop, DragDropModule, moveItemInArray } from '@angular/cdk/drag-drop';
import { MoveNodesService } from '../../services/moveNodesService';
import { MatCardModule } from '@angular/material/card';
import { MatExpansionModule } from '@angular/material/expansion';

@Component({
  imports: [
    DragDropModule,
    FormsModule,
    MatButtonModule,
    MatCardModule,
    MatExpansionModule,
    MatTooltipModule,
    MatIconModule,
    MatSlideToggle,
    ProjectAuthoringLessonComponent,
    ProjectAuthoringStepComponent,
    AddLessonButtonComponent
  ],
  styleUrl: './project-authoring.component.scss',
  templateUrl: './project-authoring.component.html'
})
export class ProjectAuthoringComponent implements OnInit {
  protected allGroupIds: string[];
  protected allLessonsCollapsed: Signal<boolean> = computed(() =>
    this.isAllLessonsExpandedValue(false)
  );
  protected allLessonsExpanded: Signal<boolean> = computed(() =>
    this.isAllLessonsExpandedValue(true)
  );
  protected batchEditMode: boolean = false;
  protected inactiveGroupNodes: any[];
  private inactiveNodes: any[];
  protected inactiveStepNodes: any[];
  protected isDragging: Signal<boolean>;
  protected items: any;
  protected lessons: any[] = [];
  protected lessonIdToExpanded: WritableSignal<{ [key: string]: boolean }> = signal({});
  protected nodeIdToChecked: any = {};
  protected nodeTypeSelected: Signal<NodeTypeSelected>;
  @Input('unitId') protected projectId?: number;
  private subscriptions: Subscription = new Subscription();

  constructor(
    private dataService: TeacherDataService,
    private deleteNodeService: DeleteNodeService,
    private deleteTranslationsService: DeleteTranslationsService,
    private moveNodesService: MoveNodesService,
    private projectService: TeacherProjectService,
    private route: ActivatedRoute,
    private router: Router
  ) {}

  ngOnInit(): void {
    this.allGroupIds = this.projectService.getAllGroupIds();
    this.projectId = Number(this.projectId);
    this.refreshProject();
    this.dataService.setCurrentNode(null);
    this.temporarilyHighlightNewNodes(history.state.newNodes);
    this.nodeTypeSelected = this.projectService.getNodeTypeSelected();
    this.isDragging = this.moveNodesService.getIsDragging();
    this.subscriptions.add(
      this.projectService.refreshProject$.subscribe(() => {
        this.refreshProject();
      })
    );
    this.expandAllLessons();
  }

  ngOnDestroy(): void {
    this.subscriptions.unsubscribe();
  }

  private refreshProject(): void {
    this.projectService.parseProject();
    this.items = this.projectService.getNodesInOrder();
    this.items.shift(); // remove the 'group0' master root node from consideration
    this.lessons = this.projectService.getOrderedGroupNodes();
    this.inactiveGroupNodes = this.projectService.getInactiveGroupNodes();
    this.inactiveStepNodes = this.projectService.getInactiveStepNodes();
    this.inactiveNodes = this.projectService.getInactiveNodes();
    this.unselectAllItems();
  }

  protected nodeClicked(nodeId: string): void {
    this.unselectAllItems();
    this.dataService.setCurrentNodeByNodeId(nodeId);
  }

  protected chooseLocation(isCopy: boolean): void {
    this.router.navigate([isCopy ? 'choose-copy-location' : 'choose-move-location'], {
      relativeTo: this.route,
      state: { selectedNodeIds: this.getSelectedNodeIds() }
    });
  }

  protected deleteSelectedNodes(): void {
    const selectedNodeIds = this.getSelectedNodeIds();
    const confirmMessage = $localize`Are you sure you want to delete the ${selectedNodeIds.length} selected item(s)?`;
    if (confirm(confirmMessage)) {
      // get the components before they're removed by the following line
      const components = this.getComponents(selectedNodeIds);
      selectedNodeIds.forEach((nodeId) => this.deleteNodeService.deleteNode(nodeId));
      this.removeLessonIdToExpandedEntries(selectedNodeIds);
      this.projectService.saveProject();
      this.refreshProject();
      this.deleteTranslationsService.tryDeleteComponents(components);
    }
  }

  private getComponents(nodeIds: string[]): ComponentContent[] {
    return nodeIds.flatMap((nodeId: string) => {
      return this.projectService.isGroupNode(nodeId)
        ? this.projectService.getComponentsFromLesson(nodeId)
        : this.projectService.getComponentsFromStep(nodeId);
    });
  }

  private getSelectedNodeIds(): string[] {
    const selectedNodeIds = [];
    this.items.forEach((item: any) => {
      if (this.nodeIdToChecked[item.id]) {
        selectedNodeIds.push(item.id);
      }
    });
    for (const inactiveNode of this.inactiveNodes) {
      if (this.nodeIdToChecked[inactiveNode.id]) {
        selectedNodeIds.push(inactiveNode.id);
      }
    }
    return selectedNodeIds;
  }

  private removeLessonIdToExpandedEntries(nodeIds: string[]): void {
    this.lessonIdToExpanded.update((lessonIdToExpanded) => {
      nodeIds.forEach((nodeId) => {
        delete lessonIdToExpanded[nodeId];
      });
      return copy(lessonIdToExpanded);
    });
  }

  private unselectAllItems(): void {
    this.items.forEach((item: any) => {
      item.checked = false;
    });
    this.inactiveGroupNodes.forEach((inactiveGroupNode: any) => {
      inactiveGroupNode.checked = false;
    });
    this.inactiveStepNodes.forEach((inactiveStepNode: any) => {
      inactiveStepNode.checked = false;
    });
    this.nodeIdToChecked = {};
    this.projectService.setNodeTypeSelected(null);
  }

  private temporarilyHighlightNewNodes(newNodes = []): void {
    if (newNodes.length > 0) {
      setTimeout(() => {
        newNodes.forEach((newNode) => temporarilyHighlightElement(newNode.id));
        scrollToElement(newNodes[0].id);
      });
    }
  }

  protected getParentGroup(nodeId: string): any {
    return this.projectService.getParentGroup(nodeId);
  }

  /**
   * The checkbox for a node was clicked. We do not allow selecting a mix of group and step nodes.
   * If any group nodes are selected, disable all step node checkboxes, and vise-versa.
   */
  protected selectNode({ id, checked }: SelectNodeEvent): void {
    this.nodeIdToChecked[id] = checked;
    this.updateNodeTypeSelected();
  }

  protected hasSelectedNodes(): boolean {
    return this.getSelectedNodeIds().length > 0;
  }

  protected hasSelectedStepsOnly(): boolean {
    return (
      this.hasSelectedNodes() &&
      this.getSelectedNodeIds().every((nodeId) => this.projectService.isApplicationNode(nodeId))
    );
  }

  private isAllLessonsExpandedValue(expanded: boolean): boolean {
    return (
      this.lessons.every((lesson) => this.lessonIdToExpanded()[lesson.id] === expanded) &&
      this.inactiveGroupNodes.every(
        (inactiveGroupNode) => this.lessonIdToExpanded()[inactiveGroupNode.id] === expanded
      )
    );
  }

  protected expandAllLessons(): void {
    this.setAllLessonsExpandedValue(true);
  }

  protected collapseAllLessons(): void {
    this.setAllLessonsExpandedValue(false);
    this.lessons.forEach((lesson) => this.unselectChildren(lesson));
    this.updateNodeTypeSelected();
  }

  private setAllLessonsExpandedValue(expanded: boolean): void {
    this.lessonIdToExpanded.update((lessonIdToExpanded) => {
      for (const lesson of this.lessons) {
        lessonIdToExpanded[lesson.id] = expanded;
      }
      for (const inactiveGroupNode of this.inactiveGroupNodes) {
        lessonIdToExpanded[inactiveGroupNode.id] = expanded;
      }
      return copy(lessonIdToExpanded);
    });
  }

  protected onExpandedChanged(event: ExpandEvent): void {
    this.lessonIdToExpanded.update((lessonIdToExpanded) => {
      lessonIdToExpanded[event.id] = event.expanded;
      return copy(lessonIdToExpanded);
    });
    const lesson = this.lessons
      .concat(this.inactiveGroupNodes)
      .find((lesson: any) => lesson.id === event.id);
    this.unselectChildren(lesson);
    this.updateNodeTypeSelected();
  }

  private unselectChildren(lesson: any): void {
    lesson.ids.forEach((childId: string) => (this.nodeIdToChecked[childId] = false));
  }

  private updateNodeTypeSelected(): void {
    let nodeTypeSelected = null;
    Object.entries(this.nodeIdToChecked).forEach(([nodeId, checked]) => {
      if (checked) {
        nodeTypeSelected = this.projectService.isGroupNode(nodeId)
          ? NodeTypeSelected.lesson
          : NodeTypeSelected.step;
      }
    });
    this.projectService.setNodeTypeSelected(nodeTypeSelected);
  }

  protected dropGroup(event: CdkDragDrop<any>): void {
    const { container, currentIndex, item, previousContainer, previousIndex } = event;
    if (previousContainer === container) {
      moveItemInArray(container.data.nodes, previousIndex, currentIndex);
    } else {
      // do nothing. the UI will be updated by moveNodesAfter() and refreshProject() calls
    }
    if (currentIndex == 0) {
      this.moveNodesService.moveNodesInsideGroup(
        [item.data.id],
        container.data.type === 'active' ? 'group0' : 'inactiveGroups'
      );
    } else {
      this.moveNodesService.moveNodesAfter(
        [item.data.id],
        container.data.nodes[currentIndex - 1].id
      );
    }
    this.projectService.checkPotentialStartNodeIdChangeThenSaveProject().then(() => {
      this.projectService.refreshProject();
    });
  }

  protected dropInactiveNode(event: CdkDragDrop<any>): void {
    const { container, currentIndex, item } = event;
    if (currentIndex == 0) {
      this.moveNodesService.moveNodesInsideGroup([item.data.id], 'inactiveNodes');
    } else {
      this.moveNodesService.moveNodesAfter(
        [item.data.id],
        container.data.nodes[currentIndex - 1].id
      );
    }
    this.projectService.checkPotentialStartNodeIdChangeThenSaveProject().then(() => {
      this.projectService.refreshProject();
    });
  }

  protected groupPredicate(item: CdkDrag<any>): boolean {
    return item.data.type === 'group';
  }

  protected stepPredicate(item: CdkDrag<any>): boolean {
    return item.data.type === 'step';
  }

  protected drag(isDragging: boolean): void {
    this.moveNodesService.setIsDragging(isDragging);
  }
}
