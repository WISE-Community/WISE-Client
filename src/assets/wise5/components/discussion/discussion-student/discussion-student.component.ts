import {
  AfterViewInit,
  Component,
  ElementRef,
  inject,
  NgZone,
  OnDestroy,
  ViewChild,
  ViewEncapsulation
} from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { applyMasonry } from '../../../common/dom/dom';
import { generateRandomKey } from '../../../common/string/string';
import { AnnotationService } from '../../../services/annotationService';
import { ConfigService } from '../../../services/configService';
import { NodeService } from '../../../services/nodeService';
import { NotebookService } from '../../../services/notebookService';
import { NotificationService } from '../../../services/notificationService';
import { StudentAssetService } from '../../../services/studentAssetService';
import { StudentDataService } from '../../../services/studentDataService';
import { StudentAssetRequest } from '../../../vle/studentAsset/StudentAssetRequest';
import { ComponentStudent } from '../../component-student.component';
import { ComponentService } from '../../componentService';
import { ComponentStateRequest } from '../../ComponentStateRequest';
import { DiscussionService } from '../discussionService';
import { ComponentHeaderComponent } from '../../../directives/component-header/component-header.component';
import { ComponentAnnotationsComponent } from '../../../directives/componentAnnotations/component-annotations.component';
import { MatCard } from '@angular/material/card';
import { NgClass } from '@angular/common';
import { MatFormField } from '@angular/material/form-field';
import { FormsModule } from '@angular/forms';
import { MatInput } from '@angular/material/input';
import { CdkTextareaAutosize } from '@angular/cdk/text-field';
import { MatButtonModule } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { ClassResponse } from '../class-response/class-response.component';
import {
  DIRECT_REPLY_FIELD,
  indexPostsById,
  PostId,
  ReplyToSend,
  resolveDirectReplyTarget
} from '../domain/directReply';
import { getMaxReplyDepth, isAuthorRecordingEnabled } from '../domain/discussionSettings';
import { AUTHOR_FIELD } from '../domain/authorship';
import {
  AuthorRequirement,
  authorsForSubmit,
  getAuthorRequirement,
  getTeamMembers,
  TeamMember
} from '../domain/authorChoice';
import { DiscussionAuthorChoiceService } from './discussionAuthorChoice.service';
import { AuthorPickerComponent } from '../author-picker/author-picker.component';
import {
  DiscussionReplyNavigation,
  DiscussionReplyTarget
} from '../domain/discussionReplyNotification';

@Component({
  encapsulation: ViewEncapsulation.None,
  imports: [
    AuthorPickerComponent,
    CdkTextareaAutosize,
    ClassResponse,
    ComponentAnnotationsComponent,
    ComponentHeaderComponent,
    FormsModule,
    MatButtonModule,
    MatCard,
    MatFormField,
    MatIcon,
    MatInput,
    NgClass
  ],
  selector: 'discussion-student',
  styleUrl: 'discussion-student.component.scss',
  templateUrl: 'discussion-student.component.html'
})
export class DiscussionStudent extends ComponentStudent implements AfterViewInit, OnDestroy {
  protected activeReplyEditorId: PostId = null;
  private alertNavigation = inject(DiscussionReplyNavigation);
  protected alertReplyUnavailable: boolean = false;
  @ViewChild('alertStatus') private alertStatus: ElementRef<HTMLElement>;
  /** An alert's reply, waiting for the classmate responses that are being read. */
  private alertTarget: DiscussionReplyTarget = null;
  private authorChoiceService = inject(DiscussionAuthorChoiceService);
  protected authorRequiredShown: boolean = false;
  protected authorRequirement: AuthorRequirement = { kind: 'omit' };
  classResponses: any[] = [];
  private classmateResponsesRequested: boolean = false;
  componentStateIdReplyingTo: number;
  directReplyToComponentStateId: PostId;
  protected highlightedReply: { rootId: PostId; replyId: PostId } = null;
  private masonryResizeObserver: ResizeObserver;
  @ViewChild('newPost', { read: ElementRef, static: false }) newPostRef: ElementRef<HTMLElement>;
  newResponse: string = '';
  @ViewChild('postsGrid', { static: false }) postsGridRef: ElementRef<HTMLElement>;
  responsesMap: any = {};
  protected selectedAuthors: number[] = [];
  private submitAuthorUserIds: number[] = null;
  retrievedClassmateResponses: boolean = false;
  studentMode: boolean = true;
  studentResponse: string = '';
  topLevelResponses: any = {};

  constructor(
    protected annotationService: AnnotationService,
    protected componentService: ComponentService,
    protected configService: ConfigService,
    protected dialog: MatDialog,
    protected discussionService: DiscussionService,
    protected nodeService: NodeService,
    protected notebookService: NotebookService,
    private notificationService: NotificationService,
    protected studentAssetService: StudentAssetService,
    protected dataService: StudentDataService,
    private ngZone: NgZone
  ) {
    super(
      annotationService,
      componentService,
      configService,
      dialog,
      nodeService,
      notebookService,
      studentAssetService,
      dataService
    );
  }

  ngOnInit(): void {
    super.ngOnInit();
    this.setAuthorRequirement();
    this.renderDiscussion();
    this.subscriptions.add(
      this.alertNavigation.target$.subscribe((target) => {
        if (
          this.mode === 'student' &&
          target?.nodeId === this.nodeId &&
          target.componentId === this.componentId
        ) {
          this.openAlertTarget(target);
        }
      })
    );
    this.subscriptions.add(
      this.annotationService.annotationReceived$.subscribe((annotation) => {
        // handle inappropriate flag annotations in real-time by re-rendering the discussion
        if (this.isForThisComponent(annotation) && annotation.type === 'inappropriateFlag') {
          this.renderDiscussion();
        }
      })
    );
    this.subscriptions.add(
      this.configService.configRetrieved$.subscribe(() => {
        if (!this.isAnonymizeResponses()) {
          this.classResponses.forEach((response) =>
            this.discussionService.setUsernames(response, this.workgroupId)
          );
        }
      })
    );
  }

  ngAfterViewInit(): void {
    if (this.postsGridRef && !CSS.supports('display', 'grid-lanes')) {
      this.masonryResizeObserver = new ResizeObserver(() => {
        this.ngZone.run(() => this.applyMasonry());
      });
      this.masonryResizeObserver.observe(this.postsGridRef.nativeElement);
      if (this.newPostRef?.nativeElement) {
        this.masonryResizeObserver.observe(this.newPostRef.nativeElement);
      }
    }
  }

  override ngOnDestroy(): void {
    super.ngOnDestroy();
    this.masonryResizeObserver?.disconnect();
  }

  protected applyMasonry(): void {
    applyMasonry(this.postsGridRef?.nativeElement);
  }

  protected renderDiscussion(): void {
    if (this.configService.isPreview()) {
      let componentStates = [];
      if (this.component.hasConnectedComponent()) {
        for (const connectedComponent of this.componentContent.connectedComponents) {
          componentStates = componentStates.concat(
            this.dataService.getComponentStatesByNodeIdAndComponentId(
              connectedComponent.nodeId,
              connectedComponent.componentId
            )
          );
        }
        if (this.isConnectedComponentImportWorkMode()) {
          componentStates = componentStates.concat(
            this.dataService.getComponentStatesByNodeIdAndComponentId(this.nodeId, this.componentId)
          );
        }
      } else {
        componentStates = this.dataService.getComponentStatesByNodeIdAndComponentId(
          this.nodeId,
          this.componentId
        );
      }
      this.setClassResponses(componentStates);
    } else {
      if (this.component.hasConnectedComponent()) {
        const retrieveWorkFromTheseComponents = [];
        for (const connectedComponent of this.componentContent.connectedComponents) {
          retrieveWorkFromTheseComponents.push({
            nodeId: connectedComponent.nodeId,
            componentId: connectedComponent.componentId
          });
        }
        if (this.isConnectedComponentImportWorkMode()) {
          retrieveWorkFromTheseComponents.push({
            nodeId: this.nodeId,
            componentId: this.componentId
          });
        }
        this.getClassmateResponsesFromComponents(retrieveWorkFromTheseComponents);
      } else {
        if (this.isClassmateResponsesGated()) {
          const componentState = this.componentState;
          if (componentState != null) {
            if (
              this.discussionService.componentStateHasStudentWork(
                componentState,
                this.componentContent
              )
            ) {
              this.getClassmateResponses();
            }
          }
        } else {
          this.getClassmateResponses();
        }
      }
    }
    this.disableComponentIfNecessary();
    this.registerStudentWorkReceivedListener();
    this.broadcastDoneRenderingComponent();
  }

  isConnectedComponentShowWorkMode() {
    if (this.component.hasConnectedComponent()) {
      let isShowWorkMode = true;
      for (const connectedComponent of this.componentContent.connectedComponents) {
        isShowWorkMode = isShowWorkMode && connectedComponent.type === 'showWork';
      }
      return isShowWorkMode;
    }
    return false;
  }

  isConnectedComponentImportWorkMode() {
    if (this.component.hasConnectedComponent()) {
      let isImportWorkMode = true;
      for (const connectedComponent of this.componentContent.connectedComponents) {
        isImportWorkMode = isImportWorkMode && connectedComponent.type === 'importWork';
      }
      return isImportWorkMode;
    }
    return false;
  }

  protected get maxReplyDepth(): number {
    return getMaxReplyDepth(this.componentContent);
  }

  /** With recording off no author field is written, as before the field existed. */
  private setAuthorRequirement(): void {
    const workgroupId = this.configService.getWorkgroupId();
    this.authorRequirement = getAuthorRequirement(
      this.configService.isPreview() ||
        this.isPreviewMode() ||
        !isAuthorRecordingEnabled(this.componentContent),
      getTeamMembers(
        this.configService.getUserIdsByWorkgroupId(workgroupId),
        this.configService.getUsernamesByWorkgroupId(workgroupId).map((user) => user.name)
      )
    );
    this.selectedAuthors =
      this.authorRequirement.kind === 'choose'
        ? this.authorChoiceService.get(this.getAuthorChoiceContext(), this.getTeamMemberIds())
        : [];
  }

  private getAuthorChoiceContext(): string {
    return [
      this.configService.getRunId(),
      this.configService.getWorkgroupId(),
      this.nodeId,
      this.componentId
    ].join('/');
  }

  private getTeamMemberIds(): number[] {
    return this.authorMembers.map((member) => member.id);
  }

  protected get authorMembers(): TeamMember[] {
    return this.authorRequirement.kind === 'choose' ? this.authorRequirement.members : [];
  }

  protected selectAuthors(userIds: number[]): void {
    this.selectedAuthors = userIds;
    if (this.authorRequirement.kind === 'choose') {
      this.authorChoiceService.set(this.getAuthorChoiceContext(), this.getTeamMemberIds(), userIds);
    }
  }

  /**
   * A new post also clears the reply fields, which are otherwise reset only when a save is
   * acknowledged, so a post sent while a reply is still saving does not become a reply.
   *
   * The authors are copied now, so changing the choice while the post saves cannot alter it, and a
   * post that cannot say who wrote it is not sent.
   */
  handleSubmitButtonClicked(reply: ReplyToSend = null): void {
    const authors = authorsForSubmit(
      this.authorRequirement,
      reply?.text ? reply.authorUserIds : this.selectedAuthors
    );
    if (!authors.ok) {
      this.authorRequiredShown = !reply?.text;
      return;
    }
    this.authorRequiredShown = false;
    this.submitAuthorUserIds = authors.userIds ?? null;
    if (reply?.text) {
      this.studentResponse = reply.text;
      this.componentStateIdReplyingTo = reply.threadRootId as number;
      this.directReplyToComponentStateId = reply.directReplyToId;
      this.isSubmit = true;
      this.isDirty = true;
    } else {
      this.studentResponse = this.newResponse;
      this.componentStateIdReplyingTo = null;
      this.directReplyToComponentStateId = null;
      this.isSubmit = true;
    }
    this.dataService.broadcastComponentSubmitTriggered({
      nodeId: this.nodeId,
      componentId: this.componentId
    });
    if (this.isPreviewMode()) {
      this.saveForAuthoringPreviewMode('submit');
    }
  }

  handleStudentWorkSavedToServerAdditionalProcessing(componentState: any): void {
    this.clearComponentValues();
    if (
      !this.isPreviewMode() &&
      this.isClassmateResponsesGated() &&
      !this.retrievedClassmateResponses
    ) {
      this.getClassmateResponses();
    } else {
      this.addClassResponse(componentState);
    }
    this.disableComponentIfNecessary();
    this.sendPostToStudentsInThread(componentState);
    this.isSubmit = null;
  }

  /**
   * Alerts the other teams in the thread: its author and everyone who has replied. The text is the
   * same whoever replied, so an alert never names a student, even in an anonymous discussion. The
   * team whose post was answered is told so; the rest are told the thread has moved.
   */
  sendPostToStudentsInThread(componentState: any): void {
    const thread = this.responsesMap?.[componentState.studentData?.componentStateIdReplyingTo];
    if (thread == null) {
      return;
    }
    const posts = [thread, ...(thread.replies ?? [])];
    const target = resolveDirectReplyTarget(componentState, indexPostsById(posts));
    const answeredWorkgroupId = target.kind === 'resolved' ? target.post.workgroupId : null;
    const fromWorkgroupId = componentState.workgroupId;
    const recipients = new Set(posts.map((post) => post.workgroupId));
    recipients.delete(fromWorkgroupId);
    recipients.delete(null);
    recipients.delete(undefined);
    for (const toWorkgroupId of recipients) {
      const notification = this.notificationService.createNewNotification(
        this.configService.getRunId(),
        this.getPeriodId(),
        'DiscussionReply',
        componentState.nodeId,
        componentState.componentId,
        fromWorkgroupId,
        toWorkgroupId,
        toWorkgroupId === answeredWorkgroupId
          ? $localize`There is a new reply to your post.`
          : $localize`There is new activity in a discussion you joined.`,
        { replyId: componentState.id }
      );
      this.notificationService.saveNotificationToServer(notification);
    }
  }

  protected doAttachStudentAsset(studentAssetRequest: StudentAssetRequest): void {
    this.attachStudentAsset(studentAssetRequest.asset);
  }

  registerStudentWorkReceivedListener() {
    this.subscriptions.add(
      this.dataService.studentWorkReceived$.subscribe((componentState) => {
        if (
          (this.isWorkFromThisComponent(componentState) ||
            this.isFromConnectedComponent(componentState)) &&
          this.isWorkFromClassmate(componentState) &&
          this.retrievedClassmateResponses
        ) {
          this.addClassResponse(componentState);
        }
      })
    );
  }

  isWorkFromThisComponent(componentState) {
    return this.isForThisComponent(componentState);
  }

  getClassmateResponsesFromComponents(components: any[] = []): void {
    const runId = this.configService.getRunId();
    const periodId = this.getPeriodId();
    this.discussionService
      .getClassmateResponsesFromComponents(runId, periodId, components)
      .subscribe((response: any) => {
        this.setClassResponses(response.studentWork, response.annotations);
        this.showPendingAlertReply();
      });
    this.classmateResponsesRequested = true;
  }

  getClassmateResponses(): void {
    const runId = this.configService.getRunId();
    const periodId = this.getPeriodId();
    this.discussionService
      .getClassmateResponses(runId, periodId, this.nodeId, this.componentId)
      .subscribe((response: any) => {
        this.setClassResponses(response.studentWork, response.annotations);
        this.showPendingAlertReply();
      });
    this.classmateResponsesRequested = true;
  }

  /**
   * The discussion is not rendered again for an alert: rendering registers another listener for
   * classmates' work, which would then add each new post twice. A discussion that has not read its
   * classmates' posts, because it is gated until the student posts, simply opens.
   */
  private openAlertTarget(target: DiscussionReplyTarget): void {
    this.alertNavigation.take(target);
    this.highlightedReply = null;
    this.alertReplyUnavailable = false;
    this.alertTarget = null;
    if (this.retrievedClassmateResponses) {
      this.showAlertReply(target);
    } else if (this.classmateResponsesRequested) {
      this.alertTarget = target;
    }
  }

  private showPendingAlertReply(): void {
    const target = this.alertTarget;
    if (target != null) {
      this.alertTarget = null;
      this.showAlertReply(target);
    }
  }

  private showAlertReply(target: DiscussionReplyTarget): void {
    const rootId = this.responsesMap[target.replyId]?.studentData?.componentStateIdReplyingTo;
    const shown = this.topLevelResponses.all?.some(
      (post: any) =>
        post.id === rootId && post.replies.some((reply: any) => reply.id === target.replyId)
    );
    if (shown) {
      this.highlightedReply = { rootId: rootId, replyId: target.replyId };
    } else {
      this.alertReplyUnavailable = true;
      setTimeout(() => {
        this.alertStatus?.nativeElement.focus();
        this.alertStatus?.nativeElement.scrollIntoView?.({ block: 'nearest' });
      });
    }
  }

  submitButtonClicked() {
    this.isSubmit = true;
    this.disableComponentIfNecessary();
    this.handleSubmitButtonClicked();
  }

  studentDataChanged() {
    this.setIsDirty(true);
    this.createComponentStateAndBroadcast('change');
  }

  /**
   * Create a new component state populated with the student data
   * @param action the action that is triggering creating of this component state
   * e.g. 'submit', 'save', 'change'
   * @return a promise that will return a component state
   */
  createComponentState(action) {
    const componentState: any = this.createNewComponentState();
    const studentData: any = {
      response: this.studentResponse,
      attachments: this.attachments
    };
    if (this.componentStateIdReplyingTo != null) {
      studentData.componentStateIdReplyingTo = this.componentStateIdReplyingTo;
      if (this.directReplyToComponentStateId != null) {
        studentData[DIRECT_REPLY_FIELD] = this.directReplyToComponentStateId;
      }
    }
    if (this.isSubmit && this.submitAuthorUserIds != null) {
      studentData[AUTHOR_FIELD] = [...this.submitAuthorUserIds];
    }
    componentState.studentData = studentData;
    componentState.componentType = 'Discussion';
    componentState.nodeId = this.nodeId;
    componentState.componentId = this.componentId;
    componentState.isSubmit = this.isSubmit;
    if (
      (this.configService.isPreview() && !this.componentStateIdReplyingTo) ||
      this.mode === 'authoring'
    ) {
      componentState.id = generateRandomKey();
    }
    if (this.isSubmit) {
      componentState.studentData.isSubmit = this.isSubmit;
      this.isSubmit = false;
      if (this.mode === 'authoring') {
        if (this.dataService.studentData == null) {
          this.dataService.studentData = {
            componentStates: [],
            events: [],
            annotations: []
          };
        }
        this.dataService.studentData.componentStates.push(componentState);
        const componentStates = this.dataService.getComponentStatesByNodeIdAndComponentId(
          this.nodeId,
          this.componentId
        );
        this.setClassResponses(componentStates);
        this.clearComponentValues();
        this.isDirty = false;
      }
    }
    return new Promise((resolve, reject) => {
      this.createComponentStateAdditionalProcessing(
        { resolve: resolve, reject: reject },
        componentState,
        action
      );
    });
  }

  clearComponentValues() {
    this.studentResponse = '';
    this.newResponse = '';
    this.attachments = [];
    this.componentStateIdReplyingTo = null;
    this.directReplyToComponentStateId = null;
    this.submitAuthorUserIds = null;
  }

  disableComponentIfNecessary() {
    super.disableComponentIfNecessary();
    if (this.component.hasConnectedComponent()) {
      for (const connectedComponent of this.componentContent.connectedComponents) {
        if (connectedComponent.type === 'showWork') {
          this.isDisabled = true;
        }
      }
    }
  }

  showSaveButton() {
    return this.componentContent.showSaveButton;
  }

  showSubmitButton() {
    return this.componentContent.showSubmitButton;
  }

  protected isClassmateResponsesGated(): boolean {
    return this.componentContent.gateClassmateResponses;
  }

  protected isAnonymizeResponses(): boolean {
    return this.componentContent.anonymizeResponses;
  }

  setClassResponses(componentStates: any[], annotations: any[] = []): void {
    this.classResponses = this.discussionService.getClassResponses(
      componentStates,
      annotations,
      this.workgroupId,
      this.studentMode,
      this.isAnonymizeResponses()
    );
    this.responsesMap = this.discussionService.getResponsesMap(this.classResponses);
    this.topLevelResponses = this.discussionService.getLevel1Responses(
      this.classResponses,
      this.componentId,
      this.workgroupId
    );
    this.retrievedClassmateResponses = true;
    setTimeout(() => this.applyMasonry());
  }

  addClassResponse(componentState: any): void {
    if (componentState.studentData.isSubmit) {
      this.discussionService.setUsernames(
        componentState,
        this.workgroupId,
        this.isAnonymizeResponses()
      );
      componentState.replies = [];
      this.classResponses.push(componentState);
      this.addResponseToResponsesMap(this.responsesMap, componentState);
      this.topLevelResponses = this.discussionService.getLevel1Responses(
        this.classResponses,
        this.componentId,
        this.workgroupId
      );
      setTimeout(() => this.applyMasonry());
    }
  }

  addResponseToResponsesMap(responsesMap: any, componentState: any): void {
    responsesMap[componentState.id] = componentState;
    const componentStateIdReplyingTo = componentState.studentData.componentStateIdReplyingTo;
    if (componentStateIdReplyingTo) {
      if (
        responsesMap[componentStateIdReplyingTo] &&
        responsesMap[componentStateIdReplyingTo].replies
      ) {
        responsesMap[componentStateIdReplyingTo].replies.push(componentState);
      }
    }
  }

  shouldCreateComponentState(request: ComponentStateRequest): boolean {
    return this.isDirty && request.isSubmit;
  }

  protected getPeriodId(): number {
    return this.configService.getPeriodId();
  }
}
