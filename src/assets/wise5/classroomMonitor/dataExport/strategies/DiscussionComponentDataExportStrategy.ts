import { removeHTMLTags } from '../../../common/string/string';
import { millisecondsToDateTime } from '../../../common/datetime/datetime';
import { AbstractComponentDataExportStrategy } from './AbstractComponentDataExportStrategy';
import {
  DirectReplyTarget,
  indexPostsById,
  PostId,
  resolveDirectReplyTarget
} from '../../../components/discussion/domain/directReply';
import { AuthorSource, resolveAuthors } from '../../../components/discussion/domain/authorship';

const AUTHOR_SOURCE_LABELS: Record<AuthorSource, string> = {
  recorded: 'Recorded (self-reported)',
  invalid: 'Invalid record',
  inferred: 'Inferred from current roster',
  unknown: 'Unknown'
};
const NOT_SUBMITTED_LABEL = 'Not submitted';
const DIRECT_REPLY_STATUS_LABELS: Record<DirectReplyTarget['kind'], string> = {
  resolved: 'Resolved',
  missingTarget: 'Target not found',
  invalidTarget: 'Invalid target'
};

export class DiscussionComponentDataExportStrategy extends AbstractComponentDataExportStrategy {
  protected defaultColumnNames = [
    '#',
    'Workgroup ID',
    'User ID 1',
    'Student Name 1',
    'User ID 2',
    'Student Name 2',
    'User ID 3',
    'Student Name 3',
    'Class Period',
    'Project ID',
    'Project Name',
    'Run ID',
    'Start Date',
    'End Date',
    'Server Timestamp',
    'Client Timestamp',
    'Node ID',
    'Component ID',
    'Component Part Number',
    'Step Title',
    'Component Type',
    'Component Prompt',
    'Student Data',
    'Thread ID',
    'Student Work ID',
    'Post Level',
    'Post Text',
    'Direct Reply To Student Work ID',
    'Direct Reply To Workgroup ID',
    'Direct Reply Status',
    'Author User IDs',
    'Author Source'
  ];

  /**
   * A reply may answer a post imported from a connected component, so those components are loaded
   * too, only to resolve whose post was answered. Rows are still written for this component alone.
   */
  protected getComponentsToRetrieve(): { nodeId: string; componentId: string }[] {
    return super.getComponentsToRetrieve().concat(
      (this.component.connectedComponents ?? []).map((connectedComponent: any) => ({
        nodeId: connectedComponent.nodeId ?? this.nodeId,
        componentId: connectedComponent.componentId
      }))
    );
  }

  protected generateComponentHeaderRow(component: any): string[] {
    return [...this.defaultColumnNames];
  }

  protected generateComponentWorkRows(
    component: any,
    columnNames: string[],
    columnNameToNumber: any,
    nodeId: string
  ) {
    const rows = [];
    const componentStates = this.dataService.getComponentStatesByComponentId(component.id);
    const postsById = indexPostsById(
      (component.connectedComponents ?? [])
        .flatMap((connectedComponent: any) =>
          this.dataService.getComponentStatesByComponentId(connectedComponent.componentId)
        )
        .concat(componentStates)
    );
    const threads = this.getThreads(componentStates);
    let rowCounter = 1;
    for (const [threadId, thread] of threads) {
      for (const post of thread.topLevelPost == null
        ? thread.replies
        : [thread.topLevelPost, ...thread.replies]) {
        rows.push(
          this.generateDiscussionComponentWorkRow(
            component,
            post.workgroupId,
            columnNames,
            columnNameToNumber,
            nodeId,
            component.id,
            rowCounter,
            post,
            threadId,
            this.isReply(post) ? resolveDirectReplyTarget(post, postsById) : null
          )
        );
        rowCounter++;
      }
    }
    return rows;
  }

  private generateDiscussionComponentWorkRow(
    component,
    workgroupId,
    columnNames,
    columnNameToNumber,
    nodeId,
    componentId,
    rowCounter,
    componentState,
    threadId,
    directReplyTarget: DirectReplyTarget
  ) {
    const row = new Array(columnNames.length);
    row.fill('');
    const userInfo = this.configService.getUserInfoByWorkgroupId(workgroupId);
    if (userInfo != null) {
      let userId1 = null;
      let userId2 = null;
      let userId3 = null;
      let studentName1 = null;
      let studentName2 = null;
      let studentName3 = null;
      if (userInfo.users[0] != null) {
        userId1 = userInfo.users[0].id;
        studentName1 = userInfo.users[0].name;
      }
      if (userInfo.users[1] != null) {
        userId2 = userInfo.users[1].id;
        studentName2 = userInfo.users[1].name;
      }
      if (userInfo.users[2] != null) {
        userId3 = userInfo.users[2].id;
        studentName3 = userInfo.users[2].name;
      }
      this.setStudentInfo(row, columnNameToNumber, componentState);
      row[columnNameToNumber['Class Period']] = userInfo.periodName;
    }

    row[columnNameToNumber['#']] = rowCounter;
    row[columnNameToNumber['Project ID']] = this.configService.getProjectId();
    row[columnNameToNumber['Project Name']] = this.projectService.getProjectTitle();
    row[columnNameToNumber['Run ID']] = this.configService.getRunId();
    this.setColumnValue(
      row,
      columnNameToNumber,
      'Start Date',
      millisecondsToDateTime(this.configService.getStartDate())
    );
    const endDate = this.configService.getEndDate();
    if (endDate != null) {
      this.setColumnValue(row, columnNameToNumber, 'End Date', millisecondsToDateTime(endDate));
    }
    if (componentState.serverSaveTime != null) {
      row[columnNameToNumber['Server Timestamp']] = millisecondsToDateTime(
        componentState.serverSaveTime
      );
    }

    if (componentState.clientSaveTime != null) {
      const clientSaveTime = new Date(componentState.clientSaveTime);
      row[columnNameToNumber['Client Timestamp']] =
        clientSaveTime.toDateString() + ' ' + clientSaveTime.toLocaleTimeString();
    }

    row[columnNameToNumber['Node ID']] = nodeId;
    row[columnNameToNumber['Step Title']] = this.projectService.getNodePositionAndTitle(nodeId);
    row[columnNameToNumber['Component Part Number']] =
      this.projectService.getNode(nodeId).getComponentPosition(componentId) + 1;
    row[columnNameToNumber['Component ID']] = component.id;
    row[columnNameToNumber['Component Type']] = component.type;
    row[columnNameToNumber['Component Prompt']] = removeHTMLTags(component.prompt);
    row[columnNameToNumber['Student Data']] = componentState.studentData;
    row[columnNameToNumber['Student Work ID']] = componentState.id;
    row[columnNameToNumber['Thread ID']] = Number(threadId);
    row[columnNameToNumber['Workgroup ID']] = workgroupId;
    row[columnNameToNumber['Post Level']] = this.getPostLevel(componentState);
    row[columnNameToNumber['Post Text']] = removeHTMLTags(componentState.studentData.response);
    this.setDirectReplyColumns(row, columnNameToNumber, directReplyTarget);
    this.setAuthorColumns(row, columnNameToNumber, componentState);
    return row;
  }

  /**
   * A top-level post leaves the columns blank. A reply that recorded no target answers the
   * top-level post. A target that cannot be resolved keeps its ID, unless the value is not an ID at
   * all, and is attributed to no workgroup.
   */
  private setDirectReplyColumns(
    row: any[],
    columnNameToNumber: any,
    target: DirectReplyTarget
  ): void {
    if (target == null) {
      return;
    }
    let targetId: PostId = '';
    let targetWorkgroupId: number | string = '';
    if (target.kind === 'resolved') {
      targetId = target.post.id;
      targetWorkgroupId = target.post.workgroupId;
    } else if (target.kind === 'missingTarget' || target.reason !== 'malformedId') {
      targetId = target.targetId;
    }
    row[columnNameToNumber['Direct Reply To Student Work ID']] = targetId;
    row[columnNameToNumber['Direct Reply To Workgroup ID']] = targetWorkgroupId;
    row[columnNameToNumber['Direct Reply Status']] = DIRECT_REPLY_STATUS_LABELS[target.kind];
  }

  /**
   * The authors recorded when the post was sent, which can differ from the User ID columns: those
   * list the workgroup's members today, after any change of team. A post without a record is
   * inferred from the same members the User ID columns show.
   *
   * A state that was saved but never submitted is not a post, so it is labelled as such rather than
   * counted among the posts whose author is inferred or unknown.
   */
  private setAuthorColumns(row: any[], columnNameToNumber: any, componentState: any): void {
    if (componentState.studentData?.isSubmit !== true) {
      row[columnNameToNumber['Author User IDs']] = '';
      row[columnNameToNumber['Author Source']] = NOT_SUBMITTED_LABEL;
      return;
    }
    const authors = resolveAuthors(componentState, (workgroupId) =>
      this.configService.getUserInfoByWorkgroupId(workgroupId)?.users?.map((user: any) => user.id)
    );
    row[columnNameToNumber['Author User IDs']] = authors.userIds.join(';');
    row[columnNameToNumber['Author Source']] = AUTHOR_SOURCE_LABELS[authors.source];
  }

  private getPostLevel(componentState) {
    if (this.isTopLevelPost(componentState)) {
      return 1;
    } else if (this.isReply(componentState)) {
      return 2;
    }
  }

  private isTopLevelPost(componentState) {
    return componentState.studentData.componentStateIdReplyingTo == null;
  }

  private isReply(componentState) {
    return componentState.studentData.componentStateIdReplyingTo != null;
  }

  private getThreads(componentStates: any[]): Map<number, { topLevelPost?: any; replies: any[] }> {
    const threads = new Map<number, { topLevelPost?: any; replies: any[] }>();
    const getThread = (threadId: number) => {
      if (!threads.has(threadId)) {
        threads.set(threadId, { replies: [] });
      }
      return threads.get(threadId);
    };
    for (const componentState of componentStates) {
      if (this.isTopLevelPost(componentState)) {
        getThread(componentState.id).topLevelPost = componentState;
      } else if (this.isReply(componentState)) {
        getThread(componentState.studentData.componentStateIdReplyingTo).replies.push(
          componentState
        );
      }
    }
    return new Map([...threads].sort(([threadId1], [threadId2]) => threadId1 - threadId2));
  }

  protected getComponentTypeWithUnderscore(): string {
    return 'discussion';
  }
}
