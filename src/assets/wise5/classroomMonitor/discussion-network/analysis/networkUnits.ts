import { DiscussionSnapshot } from '../data/discussionNetworkData.service';
import {
  buildStudentNetwork,
  buildTeamNetwork,
  DiscussionNetwork,
  StudentNetworkInput
} from './discussionNetwork';
import { buildDiscussionScope, DiscussionScope, RosterWorkgroup } from './replyEvents';
import { activeOnly, TimeWindow, windowScope, withPopulation } from './timeWindow';
import { isSameNetwork } from './unitEquivalence';

export interface UnitsOptions {
  periodId: number;
  excludeHidden: boolean;
  window: TimeWindow;
  /** Leave out authors inferred from today's class list. */
  recordedAuthorsOnly?: boolean;
  /** With a time window, keep only the nodes active in it instead of the whole discussion's. */
  activeOnly?: boolean;
}

export interface NetworkUnits {
  input: StudentNetworkInput;
  /** Every submitted post in the selected periods, before the window narrows it. */
  whole: DiscussionScope;
  /** The posts and replies in the window. */
  scope: DiscussionScope;
  untimed: number;
  teams: DiscussionNetwork;
  students: DiscussionNetwork;
  wholeTeams: DiscussionNetwork;
  wholeStudents: DiscussionNetwork;
  rosterInPeriod: RosterWorkgroup[];
  same: boolean;
}

/**
 * Both networks of one snapshot under the teacher's filters. The view and the full export both build
 * from this, so a file can never be computed differently from what the teacher is looking at.
 */
export function buildNetworkUnits(
  snapshot: DiscussionSnapshot,
  options: UnitsOptions
): NetworkUnits {
  const input = {
    ...snapshot,
    periodId: options.periodId,
    excludeHidden: options.excludeHidden,
    recordedAuthorsOnly: options.recordedAuthorsOnly === true
  };
  // Targets and authors are resolved on the whole snapshot before the window narrows it.
  const whole = buildDiscussionScope(input);
  const { scope, untimed } = windowScope(whole, options.window);
  const wholeTeams = buildTeamNetwork(whole, input);
  const wholeStudents = buildStudentNetwork(whole, input);
  const windowed = scope !== whole;
  const population = options.activeOnly ? activeOnly : withPopulation;
  const teams = windowed ? population(buildTeamNetwork(scope, input), wholeTeams) : wholeTeams;
  const students = windowed
    ? population(buildStudentNetwork(scope, input), wholeStudents)
    : wholeStudents;
  const rosterInPeriod = snapshot.roster.filter(
    (entry) => input.periodId === -1 || entry.periodId === input.periodId
  );
  // Whether the units are the same rests on who wrote every post of the discussion, so the unit
  // switch does not come and go as the window moves.
  const same = isSameNetwork(teams, students, whole, rosterInPeriod);
  return {
    input,
    whole,
    scope,
    untimed,
    teams,
    students,
    wholeTeams,
    wholeStudents,
    rosterInPeriod,
    same
  };
}
