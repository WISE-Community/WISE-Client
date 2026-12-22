import { DiscussionNetwork } from './discussionNetwork';
import { DiscussionScope, PostRecord, RosterWorkgroup } from './replyEvents';

/**
 * Whether the team and the student network are the same network under another name.
 *
 * Today's roster cannot answer this: two students who were teammates when one replied to the other
 * and have since been split are two one-member workgroups now, yet the team network still drops
 * that reply and the student network draws it. So both networks are built and compared. They are
 * the same only when every workgroup node stands for exactly one student node and the other way
 * round, and the nodes and weighted edges match under that correspondence.
 *
 * A workgroup stands for the authors of the posts it submitted that the networks show, and, when
 * it is on the selected roster, for its members today, who are nodes of the student network even
 * when they never posted. A shown post whose authors are not known counts for its team and for no
 * student, so the two are never the same while there is one, even when it gives no edge.
 */
export function isSameNetwork(
  teams: DiscussionNetwork,
  students: DiscussionNetwork,
  scope: DiscussionScope,
  rosterInPeriod: RosterWorkgroup[]
): boolean {
  if (
    teams.nodes.length !== students.nodes.length ||
    teams.edges.length !== students.edges.length
  ) {
    return false;
  }
  const studentsOf = new Map<number, Set<number>>();
  const teamsOf = new Map<number, Set<number>>();
  const relate = (workgroupId: number, userId: number) => {
    add(studentsOf, workgroupId, userId);
    add(teamsOf, userId, workgroupId);
  };
  const shown: PostRecord[] = scope.posts.filter((post) => !post.hidden);
  for (const event of scope.replies) {
    if (event.outcome.kind === 'resolved') {
      shown.push(event.outcome.target);
    }
  }
  for (const post of shown) {
    if (post.authors.userIds.length === 0) {
      return false;
    }
    post.authors.userIds.forEach((userId) => relate(post.workgroupId, userId));
  }
  for (const entry of rosterInPeriod) {
    (entry.userIds ?? []).forEach((userId) => relate(entry.workgroupId, userId));
  }
  const studentOf = new Map<number, number>();
  for (const node of teams.nodes) {
    const related = studentsOf.get(node.id);
    if (related == null || related.size !== 1) {
      return false;
    }
    studentOf.set(node.id, [...related][0]);
  }
  const teamNodes = new Map(teams.nodes.map((node) => [node.id, node]));
  for (const node of students.nodes) {
    const related = teamsOf.get(node.id);
    if (related == null || related.size !== 1 || studentOf.get([...related][0]) !== node.id) {
      return false;
    }
    const team = teamNodes.get([...related][0]);
    // The figures depend on the periods as well as the edges: a team and its one student analysed
    // in different periods give different densities from the same ties.
    if (
      team.posts !== node.posts ||
      team.replies !== node.replies ||
      team.periodId !== node.periodId ||
      team.periodConflict !== node.periodConflict ||
      team.departed !== node.departed
    ) {
      return false;
    }
  }
  const studentEdges = new Map(
    students.edges.map((edge) => [`${edge.source}>${edge.target}`, edge])
  );
  return teams.edges.every((edge) => {
    const match = studentEdges.get(`${studentOf.get(edge.source)}>${studentOf.get(edge.target)}`);
    return match != null && Math.abs(match.weight - edge.weight) < 1e-9;
  });
}

function add(map: Map<number, Set<number>>, key: number, value: number): void {
  let values = map.get(key);
  if (values == null) {
    values = new Set();
    map.set(key, values);
  }
  values.add(value);
}
