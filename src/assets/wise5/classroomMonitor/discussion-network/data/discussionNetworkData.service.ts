import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { compressToEncodedURIComponent } from 'lz-string';
import { forkJoin, Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { ConfigService } from '../../../services/configService';
import { PeerGroupService } from '../../../services/peerGroupService';
import { RosterStudent, RosterWorkgroup } from '../analysis/discussionNetwork';
import { isUserId } from '../../../components/discussion/domain/authorship';

export interface DiscussionComponentRef {
  nodeId: string;
  componentId: string;
}

/** A Discussion the network covers. */
export interface NetworkDiscussion {
  nodeId: string;
  componentId: string;
  /** The step's position and title and the component's place in it, as the grading view lists it. */
  title: string;
  /** The Discussion and the components it shows posts from. */
  components: DiscussionComponentRef[];
}

export interface DiscussionSnapshot {
  posts: any[];
  annotations: any[];
  roster: RosterWorkgroup[];
  /** Every student in a period, in a workgroup or not. */
  students: RosterStudent[];
}

/**
 * Reads a Discussion's posts straight from the teacher data endpoint.
 *
 * It does not go through TeacherDataService.retrieveStudentData, because that replaces the
 * service's shared component state and annotation caches with whatever the request returned, and
 * the rest of the Classroom Monitor would then see only this one Discussion.
 */
@Injectable()
export class DiscussionNetworkDataService {
  constructor(
    private configService: ConfigService,
    private http: HttpClient,
    private peerGroupService: PeerGroupService
  ) {}

  /**
   * @param components the Discussion and the components it imports posts from, the same set the
   * Discussion grading view shows
   */
  loadSnapshot(components: DiscussionComponentRef[]): Observable<DiscussionSnapshot> {
    const url = this.configService.getConfigParam('teacherDataURL');
    const runId = this.configService.getRunId();
    const work = new HttpParams()
      .set('runId', runId)
      .set('getStudentWork', 'true')
      .set('getEvents', 'false')
      .set('getAnnotations', 'false')
      .set('components', compressToEncodedURIComponent(JSON.stringify(components)));
    // The endpoint ignores the components filter for annotations, so ask for the type instead.
    const flags = new HttpParams()
      .set('runId', runId)
      .set('getStudentWork', 'false')
      .set('getEvents', 'false')
      .set('getAnnotations', 'true')
      .set('annotationType', 'inappropriateFlag');
    return forkJoin([
      this.http.get<any>(url, { params: work }),
      this.http.get<any>(url, { params: flags })
    ]).pipe(
      map(([workData, flagData]) => ({
        posts: workData.studentWorkList ?? [],
        annotations: flagData.annotations ?? [],
        ...this.readRoster()
      }))
    );
  }

  /**
   * Today's peer groups of one peer grouping activity, through the teacher endpoint, which also
   * covers workgroups that never posted; a post's own peerGroupId exists only for those who did.
   */
  loadPeerGroups(peerGroupingTag: string): Observable<Map<number, number | null>> {
    return this.peerGroupService
      .retrievePeerGroupInfo(peerGroupingTag)
      .pipe(map((info) => getPeerGroupOfWorkgroup(info)));
  }

  /**
   * The list also holds, per period, one entry for the students who are in no workgroup; it has no
   * workgroupId and is not a team, but its students are nodes of the student network. Only ids are
   * copied: names stay in the ConfigService and are looked up when a label is drawn.
   *
   * Read again whenever the ConfigService reloads the class list, so a team that joins without
   * posting is in the network's population at once.
   */
  readRoster(): { roster: RosterWorkgroup[]; students: RosterStudent[] } {
    const roster: RosterWorkgroup[] = [];
    const students: RosterStudent[] = [];
    for (const entry of this.configService.getClassmateUserInfos() ?? []) {
      const userIds = getMemberIds(entry);
      const workgroupId = entry.workgroupId ?? null;
      if (workgroupId != null) {
        roster.push({ workgroupId, periodId: entry.periodId, userIds });
      }
      for (const userId of userIds) {
        students.push({ userId, periodId: entry.periodId, workgroupId });
      }
    }
    return { roster, students };
  }
}

/**
 * A post or flag that arrived over the socket, added to a loaded snapshot instead of downloading
 * the whole history again. A post saved twice under one id keeps its latest copy. Returns null
 * when an item lacks what the analysis needs, and the caller then loads the snapshot in full.
 *
 * @param components the components the snapshot was loaded for; a post of any other is left out,
 * since the Discussions shown can change between a post's arrival and its merge
 */
export function mergeIntoSnapshot(
  snapshot: DiscussionSnapshot,
  posts: any[],
  annotations: any[],
  components: DiscussionComponentRef[]
): DiscussionSnapshot | null {
  const incoming = posts.map(normalizePost);
  const flags = annotations.map(normalizeAnnotation);
  if (incoming.some((post) => post == null) || flags.some((flag) => flag == null)) {
    return null;
  }
  const inScope = new Set(components.map((ref) => `${ref.nodeId}/${ref.componentId}`));
  const byId = new Map(snapshot.posts.map((post) => [post.id, post]));
  incoming
    .filter((post) => inScope.has(`${post.nodeId}/${post.componentId}`))
    .forEach((post) => byId.set(post.id, post));
  const known = new Set(snapshot.annotations.map((a) => a.id).filter((id) => id != null));
  return {
    ...snapshot,
    posts: [...byId.values()],
    annotations: [
      ...snapshot.annotations,
      ...flags.filter((annotation) => annotation.id == null || !known.has(annotation.id))
    ]
  };
}

function normalizePost(post: any): any {
  if (
    post?.id == null ||
    post.workgroupId == null ||
    post.periodId == null ||
    post.nodeId == null ||
    post.componentId == null
  ) {
    return null;
  }
  if (typeof post.studentData === 'string') {
    try {
      return { ...post, studentData: JSON.parse(post.studentData) };
    } catch {
      return null;
    }
  }
  return post;
}

function normalizeAnnotation(annotation: any): any {
  if (annotation?.studentWorkId == null) {
    return null;
  }
  if (typeof annotation.data === 'string') {
    try {
      return { ...annotation, data: JSON.parse(annotation.data) };
    } catch {
      return null;
    }
  }
  return annotation;
}

export function getDiscussionComponentRefs(
  nodeId: string,
  componentId: string,
  componentContent: any
): DiscussionComponentRef[] {
  return [
    { nodeId, componentId },
    ...(componentContent?.connectedComponents ?? []).map((connected: any) => ({
      nodeId: connected.nodeId ?? nodeId,
      componentId: connected.componentId
    }))
  ];
}

/** The components of several Discussions, each once, in the order first listed. */
export function mergeComponentRefs(lists: DiscussionComponentRef[][]): DiscussionComponentRef[] {
  const seen = new Set<string>();
  return lists.flat().filter((ref) => {
    const key = `${ref.nodeId}/${ref.componentId}`;
    if (seen.has(key)) {
      return false;
    }
    seen.add(key);
    return true;
  });
}

function getMemberIds(entry: any): number[] {
  const ids = Array.isArray(entry.users)
    ? entry.users.map((user: any) => user?.id)
    : (entry.userIds ?? []);
  return [...new Set<number>(ids.filter(isUserId))];
}

/**
 * Maps each workgroup in a peer group to that group. A workgroup listed in two groups of the same
 * activity maps to null, so that it is never counted as sharing a group with either.
 */
export function getPeerGroupOfWorkgroup(info: any): Map<number, number | null> {
  const groupOf = new Map<number, number | null>();
  for (const peerGroup of info?.peerGroups ?? []) {
    for (const member of peerGroup?.members ?? []) {
      if (member?.id == null || peerGroup.id == null) {
        continue;
      }
      groupOf.set(member.id, groupOf.has(member.id) ? null : peerGroup.id);
    }
  }
  return groupOf;
}
