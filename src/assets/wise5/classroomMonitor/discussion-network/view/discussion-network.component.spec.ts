import { Component, input, output, signal } from '@angular/core';
import { ComponentFixture, fakeAsync, flush, TestBed, tick } from '@angular/core/testing';
import { BehaviorSubject, Subject } from 'rxjs';
import { By } from '@angular/platform-browser';
import { MatTooltip } from '@angular/material/tooltip';
import { filter } from 'rxjs/operators';
import { AnnotationService } from '../../../services/annotationService';
import { ConfigService } from '../../../services/configService';
import { ProjectService } from '../../../services/projectService';
import { TeacherWebSocketService } from '../../../services/teacherWebSocketService';
import {
  DiscussionNetworkDataService,
  DiscussionSnapshot
} from '../data/discussionNetworkData.service';
import { DiscussionNetworkComponent } from './discussion-network.component';
import { EdgeClick, NetworkCanvasComponent, NodeClick } from './network-canvas.component';
import { NetworkExportMenuComponent } from './network-export-menu.component';
import { FullscreenOverlayContainer, OverlayContainer } from '@angular/cdk/overlay';
import { MatDialog } from '@angular/material/dialog';

const snapshot: DiscussionSnapshot = {
  posts: [
    {
      id: 1,
      workgroupId: 10,
      periodId: 1,
      nodeId: 'node1',
      componentId: 'discussion',
      serverSaveTime: 1,
      studentData: { isSubmit: true }
    }
  ],
  annotations: [],
  roster: [{ workgroupId: 10, periodId: 1, userIds: [5] }],
  students: [{ userId: 5, periodId: 1, workgroupId: 10 }]
};

// Teams 10 and 11 replied to each other; 12 replied to 10.
const three: DiscussionSnapshot = {
  posts: [
    { id: 1, workgroupId: 10, periodId: 1, serverSaveTime: 1, studentData: { isSubmit: true } },
    {
      id: 2,
      workgroupId: 11,
      periodId: 1,
      serverSaveTime: 2,
      studentData: {
        isSubmit: true,
        componentStateIdReplyingTo: 1,
        directReplyToComponentStateId: 1
      }
    },
    {
      id: 3,
      workgroupId: 10,
      periodId: 1,
      serverSaveTime: 3,
      studentData: {
        isSubmit: true,
        componentStateIdReplyingTo: 1,
        directReplyToComponentStateId: 2
      }
    },
    {
      id: 4,
      workgroupId: 12,
      periodId: 1,
      serverSaveTime: 4,
      studentData: {
        isSubmit: true,
        componentStateIdReplyingTo: 1,
        directReplyToComponentStateId: 1
      }
    }
  ],
  annotations: [],
  roster: [
    { workgroupId: 10, periodId: 1, userIds: [5] },
    { workgroupId: 11, periodId: 1, userIds: [6] },
    { workgroupId: 12, periodId: 1, userIds: [7] }
  ],
  students: [
    { userId: 5, periodId: 1, workgroupId: 10 },
    { userId: 6, periodId: 1, workgroupId: 11 },
    { userId: 7, periodId: 1, workgroupId: 12 }
  ]
};

/**
 * Stands in for the drawing, which needs WebGL; network-canvas.component.spec.ts tests the drawing.
 * It keeps the frame and its slots, since the view puts its own controls and panels in them.
 */
@Component({
  selector: 'network-canvas',
  template: `<div class="graph-frame">
    <ng-content />
    <div class="graph-controls"><ng-content select="[graphControl]" /></div>
  </div>`
})
class CanvasStub {
  readonly network = input<any>();
  readonly positions = input<any>();
  readonly metrics = input<any>();
  readonly directed = input<boolean>();
  readonly labels = input<Map<number, string>>();
  readonly focused = input<number>();
  readonly nodeClick = output<NodeClick>();
  readonly edgeClick = output<EdgeClick>();
  readonly fullscreenChange = output<boolean>();
  readonly fullscreen = signal(false);
  readonly renderFailed = signal(false);
}

describe('DiscussionNetworkComponent', () => {
  let fixture: ComponentFixture<DiscussionNetworkComponent>;
  let component: any;
  let loads: Subject<DiscussionSnapshot>[];
  let loadedRefs: any[][];
  let studentWork: Subject<any>;
  let savedAnnotations: Subject<any>;
  let connection: BehaviorSubject<boolean>;
  let configRetrieved: Subject<any>;
  let liveRoster: { roster: any[]; students: any[] };
  let peerGroupLoads: { tag: string; load: Subject<Map<number, number | null>> }[];
  let permissions: { canViewStudentNames: boolean };

  /**
   * An element of the export menu, opening the menu first: the menu is rendered in an overlay, and
   * only while it is open.
   */
  function exportItem<T extends HTMLElement = HTMLButtonElement>(selector: string): T | null {
    const trigger: HTMLButtonElement = fixture.nativeElement.querySelector('.export-menu');
    if (trigger.getAttribute('aria-expanded') !== 'true') {
      trigger.click();
    }
    fixture.detectChanges();
    const panel = document.getElementById(trigger.getAttribute('aria-controls'));
    return panel?.querySelector<T>(selector) ?? null;
  }

  function canvas(): CanvasStub {
    return fixture.debugElement.query(By.directive(CanvasStub)).componentInstance;
  }

  function exporter(): any {
    return fixture.debugElement.query(By.directive(NetworkExportMenuComponent)).componentInstance;
  }

  beforeEach(() => {
    loads = [];
    loadedRefs = [];
    peerGroupLoads = [];
    studentWork = new Subject();
    savedAnnotations = new Subject();
    connection = new BehaviorSubject(true);
    configRetrieved = new Subject();
    liveRoster = { roster: snapshot.roster, students: snapshot.students };
    const rxStomp = {
      connected$: connection.pipe(filter((connected) => connected)),
      connected: () => connection.value
    };
    const configService = jasmine.createSpyObj('ConfigService', [
      'getPermissions',
      'getDisplayUsernamesByWorkgroupId',
      'getPeriods',
      'getClassmateUserInfos',
      'getRunId'
    ]);
    configService.getRunId.and.returnValue(804);
    configService.getClassmateUserInfos.and.returnValue([]);
    permissions = { canViewStudentNames: false };
    configService.getPermissions.and.callFake(() => permissions);
    configService.getDisplayUsernamesByWorkgroupId.and.returnValue('');
    configService.getPeriods.and.returnValue([]);
    configService.configRetrieved$ = configRetrieved;
    const dataService = {
      readRoster: () => liveRoster,
      loadPeerGroups: (tag: string) => {
        const load = new Subject<Map<number, number | null>>();
        peerGroupLoads.push({ tag, load });
        return load;
      },
      loadSnapshot: (refs: any[]) => {
        const load = new Subject<DiscussionSnapshot>();
        loads.push(load);
        loadedRefs.push(refs);
        return load;
      }
    };
    TestBed.configureTestingModule({
      imports: [DiscussionNetworkComponent],
      providers: [
        { provide: ConfigService, useValue: configService },
        {
          provide: ProjectService,
          useValue: {
            getPeerGroupings: () => [{ tag: 'pairs', name: 'Pairs' }],
            getFlattenedProjectAsNodeIds: () => ['node1', 'node2'],
            getComponents: (nodeId: string) =>
              nodeId === 'node1'
                ? [
                    { id: 'discussion', type: 'Discussion' },
                    { id: 'text', type: 'OpenResponse' }
                  ]
                : [
                    { id: 'intro', type: 'HTML' },
                    {
                      id: 'second',
                      type: 'Discussion',
                      connectedComponents: [{ nodeId: 'node1', componentId: 'discussion' }]
                    }
                  ],
            getComponent: (nodeId: string, componentId: string) =>
              nodeId === 'node2' && componentId === 'second'
                ? {
                    id: 'second',
                    type: 'Discussion',
                    connectedComponents: [{ nodeId: 'node1', componentId: 'discussion' }]
                  }
                : null,
            getNodePositionAndTitle: (nodeId: string) =>
              nodeId === 'node1' ? '1.1: One' : '1.2: Two',
            componentHasWork: (component: any) => component.type !== 'HTML'
          }
        },
        // The classroom monitor provides the dialog service this view's own dialog registers with.
        MatDialog,
        { provide: AnnotationService, useValue: { annotationSavedToServer$: savedAnnotations } },
        {
          provide: TeacherWebSocketService,
          useValue: {
            newStudentWorkReceived$: studentWork,
            newAnnotationReceived$: new Subject(),
            rxStomp
          }
        }
      ]
    }).overrideComponent(DiscussionNetworkComponent, {
      remove: { imports: [NetworkCanvasComponent], providers: [DiscussionNetworkDataService] },
      add: {
        imports: [CanvasStub],
        providers: [{ provide: DiscussionNetworkDataService, useValue: dataService }]
      }
    });
    fixture = TestBed.createComponent(DiscussionNetworkComponent);
    fixture.componentRef.setInput('nodeId', 'node1');
    fixture.componentRef.setInput('componentId', 'discussion');
    fixture.componentRef.setInput('periodId', 1);
    component = fixture.componentInstance;
  });

  function settle(load: Subject<DiscussionSnapshot>, value = snapshot): void {
    load.next(value);
    load.complete();
    tick(600);
    fixture.detectChanges();
  }

  it('finishes its first load however often the class posts meanwhile', fakeAsync(() => {
    fixture.detectChanges();
    tick(600);
    expect(loads.length).toEqual(1);
    for (let i = 0; i < 5; i++) {
      studentWork.next({ studentWork: { nodeId: 'node1', componentId: 'discussion' } });
      tick(600);
    }
    expect(loads.length).toEqual(1);
    settle(loads[0]);
    expect(component.network()).not.toBeNull();
    expect(loads.length).toEqual(2);
    settle(loads[1]);
    expect(loads.length).toEqual(2);
    flush();
  }));

  const post = { studentWork: { nodeId: 'node1', componentId: 'discussion' } };

  it('loads at once, without waiting for the class to stop posting', fakeAsync(() => {
    fixture.detectChanges();
    tick(0);
    expect(loads.length).toEqual(1);
    flush();
  }));

  it('still reloads while the class posts faster than the reload window', fakeAsync(() => {
    fixture.detectChanges();
    tick(0);
    settle(loads[0]);
    for (let i = 0; i < 10; i++) {
      studentWork.next(post);
      tick(100);
    }
    expect(loads.length).toEqual(2);
    settle(loads[1]);
    flush();
  }));

  it('reloads after a reconnect, but not for the connection it found on opening', fakeAsync(() => {
    fixture.detectChanges();
    tick(600);
    settle(loads[0]);
    expect(loads.length).toEqual(1);
    connection.next(false);
    connection.next(true);
    tick(600);
    expect(loads.length).toEqual(2);
    settle(loads[1]);
    flush();
  }));

  it('ignores posts to other components', fakeAsync(() => {
    fixture.detectChanges();
    tick(600);
    settle(loads[0]);
    studentWork.next({ studentWork: { nodeId: 'node1', componentId: 'other' } });
    tick(600);
    expect(loads.length).toEqual(1);
    flush();
  }));

  it('reloads when this teacher hides a post', fakeAsync(() => {
    fixture.detectChanges();
    tick(600);
    settle(loads[0]);
    savedAnnotations.next({ type: 'inappropriateFlag' });
    tick(600);
    expect(loads.length).toEqual(2);
    settle(loads[1]);
    flush();
  }));

  describe('keeping a loaded network current', () => {
    const reply = (id: number, workgroupId: number, target: number) => ({
      id,
      workgroupId,
      periodId: 1,
      nodeId: 'node1',
      componentId: 'discussion',
      componentType: 'Discussion',
      serverSaveTime: 10 + id,
      studentData: {
        isSubmit: true,
        componentStateIdReplyingTo: 1,
        directReplyToComponentStateId: target
      }
    });
    const twoTeams: DiscussionSnapshot = {
      posts: [three.posts[0], three.posts[1]],
      annotations: [],
      roster: three.roster.slice(0, 2),
      students: three.students.slice(0, 2)
    };

    function open(value: DiscussionSnapshot = twoTeams): void {
      liveRoster = { roster: value.roster, students: value.students };
      fixture.detectChanges();
      tick(0);
      settle(loads[0], value);
    }

    it('takes in a team that joins without posting, without downloading the posts again', fakeAsync(() => {
      open();
      expect(component.network().nodes.length).toEqual(2);
      expect(component.analysis().whole.density).toEqual(0.5);
      liveRoster = { roster: three.roster, students: three.students };
      configRetrieved.next({});
      tick(3000);
      fixture.detectChanges();
      expect(loads.length).toEqual(1);
      expect(component.network().nodes.map((node) => node.id)).toEqual([10, 11, 12]);
      expect(component.analysis().whole.density).toEqual(1 / 6);
      expect(exporter().blocked()).toBeFalse();
      flush();
    }));

    it('keeps the new team when its first post arrives before the class list does', fakeAsync(() => {
      open();
      studentWork.next({ studentWork: reply(9, 12, 1) });
      tick(600);
      liveRoster = { roster: three.roster, students: three.students };
      configRetrieved.next({});
      tick(600);
      fixture.detectChanges();
      expect(loads.length).toEqual(1);
      expect(component.network().nodes.map((node) => node.id)).toEqual([10, 11, 12]);
      expect(component.network().edges.map((edge) => [edge.source, edge.target])).toEqual([
        [11, 10],
        [12, 10]
      ]);
      flush();
    }));

    it('adds a post that arrives over the socket instead of downloading every post', fakeAsync(() => {
      open(three);
      expect(component.network().edges.length).toEqual(3);
      studentWork.next({ studentWork: reply(9, 12, 2) });
      studentWork.next({ studentWork: reply(9, 12, 2) });
      tick(600);
      fixture.detectChanges();
      expect(loads.length).toEqual(1);
      expect(component.network().edges.length).toEqual(4);
      expect(component.scope().replies.length).toEqual(4);
      flush();
    }));

    it('adds a post that arrives during a load once the load is in', fakeAsync(() => {
      fixture.detectChanges();
      tick(0);
      studentWork.next({ studentWork: reply(9, 12, 1) });
      tick(600);
      settle(loads[0], three);
      expect(loads.length).toEqual(1);
      expect(component.scope().replies.map((event) => event.reply.id)).toEqual([2, 3, 4, 9]);
      flush();
    }));

    it('does nothing while its tab is hidden, and catches up in one load when shown', fakeAsync(() => {
      open(three);
      fixture.componentRef.setInput('active', false);
      fixture.detectChanges();
      studentWork.next({ studentWork: reply(9, 12, 2) });
      configRetrieved.next({});
      connection.next(false);
      connection.next(true);
      tick(3000);
      expect(loads.length).toEqual(1);
      fixture.componentRef.setInput('active', true);
      fixture.detectChanges();
      tick(0);
      expect(loads.length).toEqual(2);
      settle(loads[1], three);
      expect(loads.length).toEqual(2);
      flush();
    }));

    it('keeps the layout when only the time window or a flag changes', fakeAsync(() => {
      open(three);
      const laidOut = component.positions();
      component.timeWindow.set({ start: 12, end: null });
      fixture.detectChanges();
      expect(component.network().edges.length).toBeLessThan(3);
      expect(component.positions()).toBe(laidOut);
      studentWork.next({ studentWork: reply(9, 12, 2) });
      tick(600);
      fixture.detectChanges();
      expect(component.positions()).not.toBe(laidOut);
      flush();
    }));
  });

  it('shows one network and says so when the team and student networks are the same', fakeAsync(() => {
    fixture.detectChanges();
    tick(0);
    settle(loads[0]);
    expect(fixture.nativeElement.querySelector('mat-button-toggle-group.unit')).toBeNull();
    expect(fixture.nativeElement.querySelector('.same-network')).not.toBeNull();
    expect(component.network().unit).toEqual('team');
    component.setUnit('student');
    expect(component.network().unit).toEqual('team');
    expect(component.unit()).toEqual('team');
    flush();
  }));

  it('offers both units when they differ, and leaves a focus behind when switching', fakeAsync(() => {
    // Student 6 answered student 5 in their own team: no team edge, one student edge.
    const team: DiscussionSnapshot = {
      posts: [
        {
          id: 1,
          workgroupId: 10,
          periodId: 1,
          serverSaveTime: 1,
          studentData: { isSubmit: true, authorUserIds: [5] }
        },
        {
          id: 2,
          workgroupId: 10,
          periodId: 1,
          serverSaveTime: 2,
          studentData: {
            isSubmit: true,
            authorUserIds: [6],
            componentStateIdReplyingTo: 1,
            directReplyToComponentStateId: 1
          }
        }
      ],
      annotations: [],
      roster: [{ workgroupId: 10, periodId: 1, userIds: [5, 6] }],
      students: [
        { userId: 5, periodId: 1, workgroupId: 10 },
        { userId: 6, periodId: 1, workgroupId: 10 }
      ]
    };
    fixture.detectChanges();
    tick(0);
    settle(loads[0], team);
    expect(fixture.nativeElement.querySelector('mat-button-toggle-group.unit')).not.toBeNull();
    expect(component.network().edges.length).toEqual(0);
    component.focus(10);
    component.setUnit('student');
    fixture.detectChanges();
    expect(component.selected()).toBeNull();
    expect(component.network().unit).toEqual('student');
    component.setUnit('team');
    expect(component.selected()).toBeNull();
    component.setUnit('student');
    expect(component.network().edges.map((e: any) => [e.source, e.target])).toEqual([[6, 5]]);
    expect(
      component
        .rows()
        .map((row: any) => row.label)
        .sort()
    ).toEqual(['Student 5', 'Student 6']);
    expect(fixture.nativeElement.querySelector('.authorship').textContent).toContain(
      '2 chosen by the students'
    );
    component.focus(5);
    expect(component.selected()).toEqual(5);
    // The next load finds the units the same, so the team network is shown and student 5 is not a
    // team.
    savedAnnotations.next({ type: 'inappropriateFlag' });
    tick(600);
    settle(loads[1]);
    expect(component.network().unit).toEqual('team');
    expect(component.selected()).toBeNull();
    expect(component.shown()).toBe(component.network());
    flush();
  }));

  it('describes where the authors of the replies and of the posts they answered came from', fakeAsync(() => {
    // Student 5 answered a post saved before authors were recorded, credited to 7, alone in team 11.
    const mixed: DiscussionSnapshot = {
      posts: [
        { id: 1, workgroupId: 11, periodId: 1, serverSaveTime: 1, studentData: { isSubmit: true } },
        {
          id: 2,
          workgroupId: 10,
          periodId: 1,
          serverSaveTime: 2,
          studentData: {
            isSubmit: true,
            authorUserIds: [5],
            componentStateIdReplyingTo: 1,
            directReplyToComponentStateId: 1
          }
        }
      ],
      annotations: [],
      roster: [
        { workgroupId: 10, periodId: 1, userIds: [5, 6] },
        { workgroupId: 11, periodId: 1, userIds: [7] }
      ],
      students: [
        { userId: 5, periodId: 1, workgroupId: 10 },
        { userId: 6, periodId: 1, workgroupId: 10 },
        { userId: 7, periodId: 1, workgroupId: 11 }
      ]
    };
    fixture.detectChanges();
    tick(0);
    settle(loads[0], mixed);
    component.setUnit('student');
    expect(component.network().unit).toEqual('student');
    expect(exporter().describeExport(component.network())).toContain(
      'Of the 1 replies to a shown post, the authors of the reply were 1 recorded, 0 inferred, ' +
        '0 not known, and the authors of the post it answered were 0 recorded, 1 inferred, 0 not known.'
    );
    flush();
  }));

  it('shows the teacher summary above the drawing and warns that a small network is indicative', fakeAsync(() => {
    fixture.detectChanges();
    tick(0);
    settle(loads[0]);
    const summary: HTMLElement = fixture.nativeElement.querySelector('network-summary');
    expect(summary).not.toBeNull();
    expect(summary.querySelector('.density .value').textContent.trim()).toEqual('n/a');
    expect(summary.querySelector('.isolates .value').textContent.trim()).toEqual('1');
    expect(summary.querySelector('.small-network')).not.toBeNull();
    // Definitions sit behind an info button on each card. The plain-language guide starts closed,
    // and the technical notes sit in a closed disclosure inside it.
    expect(summary.querySelector('.explain')).toBeNull();
    expect(summary.querySelectorAll('.figure .info').length).toEqual(5);
    expect(summary.querySelector('.density .info').getAttribute('aria-label')).toEqual(
      'Definition of density'
    );
    const notes: HTMLElement = fixture.nativeElement.querySelector('section.reading-notes');
    expect(notes.hidden).toBeTrue();
    expect(notes.querySelector<HTMLDetailsElement>('details.more-notes').open).toBeFalse();
    expect(notes.querySelector('details.more-notes .coverage')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('.drawn-count').textContent).toContain(
      '0 of 0 replies drawn'
    );
    expect(notes.querySelector('.coverage').textContent).toContain('0 of 0 replies');
    expect(summary.querySelector('.coverage')).toBeNull();
    flush();
  }));

  it('computes the advanced figures only once their section is opened', fakeAsync(() => {
    fixture.detectChanges();
    tick(0);
    settle(loads[0]);
    expect(fixture.nativeElement.querySelector('network-advanced')).toBeNull();
    component.advancedOpen.set(true);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('network-advanced')).not.toBeNull();
    flush();
  }));

  it('adds a chosen figure to the table as a column, showing n/a where it does not apply', fakeAsync(() => {
    fixture.detectChanges();
    tick(0);
    settle(loads[0]);
    const pageRank = component.availableColumns().find((c: any) => c.key === 'pageRank');
    const constraint = component.availableColumns().find((c: any) => c.key === 'constraint');
    component.toggleColumn(constraint, true);
    component.toggleColumn(pageRank, true);
    fixture.detectChanges();
    const headers = Array.from(fixture.nativeElement.querySelectorAll('table.metrics th')).map(
      (th: any) => th.querySelector('.th-label > span').textContent.trim()
    );
    expect(headers.slice(-2)).toEqual(['PageRank', 'Constraint']);
    // Every column explains itself behind an info button, the added ones included, and each
    // button is named after its column. A tap opens the definition, as touch screens need.
    const buttons = fixture.debugElement.queryAll(By.css('table.metrics th button.col-info'));
    const tips = buttons.map((button) => button.injector.get(MatTooltip));
    expect(tips.length).toEqual(headers.length);
    expect(tips[1].message).toContain('Posts and replies');
    expect(tips[tips.length - 1].message).toEqual(component['columnTitle'](constraint));
    expect(buttons.map((button) => button.nativeElement.getAttribute('aria-label'))).toEqual(
      headers.map((header) => `Definition of ${header}`)
    );
    spyOn(tips[1], 'show');
    buttons[1].nativeElement.click();
    expect(tips[1].show).toHaveBeenCalled();
    const cells = Array.from(fixture.nativeElement.querySelectorAll('table.metrics tbody td')).map(
      (td: any) => td.textContent.trim()
    );
    expect(cells.slice(-2)).toEqual(['1.000', 'n/a']);
    component.toggleColumn(pageRank, false);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('table.metrics thead th').length).toEqual(9);
    flush();
  }));

  it('computes the E-I index over the peer groups of the chosen activity', fakeAsync(() => {
    fixture.detectChanges();
    tick(0);
    settle(loads[0], three);
    component.advancedOpen.set(true);
    fixture.detectChanges();
    const select: HTMLSelectElement = fixture.nativeElement.querySelector('select.grouping');
    select.value = 'pairs';
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(peerGroupLoads.map((l) => l.tag)).toEqual(['pairs']);
    peerGroupLoads[0].load.next(
      new Map([
        [10, 1],
        [11, 1],
        [12, 2]
      ])
    );
    fixture.detectChanges();
    const text = (selector: string) =>
      fixture.nativeElement.querySelector(selector).textContent.replace(/\s+/g, ' ');
    expect(text('.ei')).toContain('E-I index -0.333');
    expect(text('.ei-counts')).toContain('1 ties across groups, 2 within a group, and 0 left out');
    // A reload reads the peer groups again; until they arrive the last ones stay.
    savedAnnotations.next({ type: 'inappropriateFlag' });
    tick(600);
    settle(loads[1], three);
    expect(peerGroupLoads.length).toEqual(2);
    expect(text('.ei')).toContain('-0.333');
    peerGroupLoads[1].load.next(new Map([[10, 1]]));
    fixture.detectChanges();
    // Now only team 10 has a known group, so every tie touches a node without one.
    expect(text('.ei')).toContain('E-I index n/a');
    expect(text('.ei-counts')).toContain('3 left out');
    flush();
  }));

  it('ignores direction everywhere on screen when asked, but not in the exports', fakeAsync(() => {
    fixture.detectChanges();
    tick(0);
    settle(loads[0], three);
    const text = (selector: string) =>
      fixture.nativeElement.querySelector(selector)?.textContent.replace(/\s+/g, ' ').trim();
    expect(text('network-summary .density .value')).toEqual('50%');
    const hub = component.availableColumns().find((c: any) => c.key === 'hub');
    const closeness = component.availableColumns().find((c: any) => c.key === 'harmonicIn');
    component.toggleColumn(hub, true);
    component.toggleColumn(closeness, true);
    const date = new Date(2026, 10, 16);
    const staticBefore = exporter().gexfContent(false, date);
    const dynamicBefore = exporter().gexfContent(true, date);
    const toggle = fixture.nativeElement.querySelectorAll('.direction button');
    toggle[1].click();
    fixture.detectChanges();
    expect(component.directed()).toBeFalse();
    // The drawing is told to ignore direction too; see the canvas spec for what it then draws.
    expect(canvas().directed()).toBeFalse();
    expect(canvas().metrics()).toBe(component.shownAnalysis().nodes);
    // The exports are the same files whichever direction the screen shows.
    expect(exporter().gexfContent(false, date)).toEqual(staticBefore);
    expect(exporter().gexfContent(true, date)).toEqual(dynamicBefore);
    // Two of the three pairs replied to each other in some direction.
    expect(text('network-summary .density .value')).toEqual('66.7%');
    expect(fixture.nativeElement.querySelector('network-summary .reciprocity')).toBeNull();
    expect(text('network-summary .centralization .name')).toContain('Centralization of contacts');
    const headers = Array.from(fixture.nativeElement.querySelectorAll('table.metrics th')).map(
      (th: any) => th.querySelector('.th-label > span').textContent.trim()
    );
    expect(headers).toEqual([
      'Team',
      'Posts',
      'Contacts',
      'Replies exchanged',
      'Betweenness',
      'Community',
      'Closeness'
    ]);
    // Team 10 exchanged replies with 11 and 12: one out, two in. Ignoring direction it lies on the
    // only shortest path between 11 and 12, once.
    const first = Array.from(
      fixture.nativeElement.querySelectorAll('table.metrics tbody tr')[0].querySelectorAll('td')
    ).map((td: any) => td.textContent.trim());
    expect(first.slice(1, 5)).toEqual(['2', '2', '3', '1']);
    expect(component.availableColumns().some((c: any) => c.key === 'hub')).toBeFalse();
    expect(fixture.nativeElement.querySelector('.hits')).toBeNull();
    expect(exportItem('.export-gexf .export-scope').textContent).toContain('Keeps reply direction');
    // The exports keep direction: the analysis they read is the directed one.
    expect(component.analysis().undirected).toBeFalse();
    expect(component.shownAnalysis().undirected).toBeTrue();
    component.advancedOpen.set(true);
    fixture.detectChanges();
    expect(text('.dyads')).toContain('2 replied to each other in at least one direction and 1 not');
    expect(
      Array.from(fixture.nativeElement.querySelectorAll('table.triads td')).map((td: any) =>
        td.textContent.trim()
      )
    ).toEqual(['0', '0', '1', '0']);
    // E-I counts each pair once: 10-11 within peer group 1, 10-12 across.
    const select: HTMLSelectElement = fixture.nativeElement.querySelector('select.grouping');
    select.value = 'pairs';
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    peerGroupLoads[peerGroupLoads.length - 1].load.next(
      new Map([
        [10, 1],
        [11, 1],
        [12, 2]
      ])
    );
    fixture.detectChanges();
    expect(text('.ei')).toContain('E-I index 0.000');
    expect(text('.ei-counts')).toContain('1 ties across groups, 1 within a group, and 0 left out');
    toggle[0].click();
    fixture.detectChanges();
    // A column chosen before comes back with direction.
    expect(component.tableColumns().map((c: any) => c.key)).toEqual(['hub', 'harmonicIn']);
    expect(text('network-summary .density .value')).toEqual('50%');
    flush();
  }));

  it('explains why hub and authority read n/a beside the table, open section or not', fakeAsync(() => {
    fixture.detectChanges();
    tick(0);
    settle(loads[0]);
    const hub = component.availableColumns().find((c: any) => c.key === 'hub');
    component.toggleColumn(hub, true);
    fixture.detectChanges();
    expect(component.advancedOpen()).toBeFalse();
    expect(fixture.nativeElement.querySelector('.hits').textContent).toContain('at least one tie');
    component.toggleColumn(hub, false);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.hits')).toBeNull();
    flush();
  }));

  it('keeps the filters and the reading guide behind toolbar buttons, and counts the filters set', fakeAsync(() => {
    fixture.detectChanges();
    tick(0);
    settle(loads[0]);
    const panel: HTMLElement = fixture.nativeElement.querySelector('.filter-panel');
    const toggle: HTMLButtonElement = fixture.nativeElement.querySelector('.filters-toggle');
    expect(panel.hidden).toBeTrue();
    expect(toggle.querySelector('.filter-count')).toBeNull();
    toggle.click();
    fixture.detectChanges();
    expect(panel.hidden).toBeFalse();
    expect(toggle.getAttribute('aria-expanded')).toEqual('true');
    panel.querySelector<HTMLInputElement>('mat-checkbox input').click();
    fixture.detectChanges();
    tick(600);
    fixture.detectChanges();
    expect(toggle.querySelector('.filter-count').textContent.trim()).toEqual('1');
    const start: HTMLInputElement = panel.querySelector('.window-start');
    start.value = '2026-11-11T00:00';
    start.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    panel.querySelector<HTMLButtonElement>('.apply-window').click();
    fixture.detectChanges();
    tick(600);
    fixture.detectChanges();
    expect(toggle.querySelector('.filter-count').textContent.trim()).toEqual('2');
    const help: HTMLElement = fixture.nativeElement.querySelector('section.reading-notes');
    fixture.nativeElement.querySelector('.help-toggle').click();
    fixture.detectChanges();
    expect(help.hidden).toBeFalse();
    help.querySelector<HTMLButtonElement>('.help-close').click();
    fixture.detectChanges();
    expect(help.hidden).toBeTrue();
    expect(document.activeElement).toBe(fixture.nativeElement.querySelector('.help-toggle'));
    flush();
  }));

  it('keeps the last network but will not export it after a reload fails', fakeAsync(() => {
    fixture.detectChanges();
    tick(600);
    settle(loads[0]);
    savedAnnotations.next({ type: 'inappropriateFlag' });
    tick(600);
    loads[1].error(new Error('offline'));
    tick(600);
    fixture.detectChanges();
    expect(component.network()).not.toBeNull();
    expect(component.failed()).toBeTrue();
    expect(exportItem('.export-gexf').disabled).toBeTrue();
    flush();
  }));
  describe('reading the replies behind a tie', () => {
    // The three teams of `three`, with something written in each post.
    const written: DiscussionSnapshot = {
      ...three,
      posts: three.posts.map((post) => ({
        ...post,
        studentData: { ...post.studentData, response: `Text of post ${post.id}` }
      }))
    };

    function open(): HTMLElement {
      tick(500);
      fixture.detectChanges();
      return document.querySelector('edge-conversation-dialog');
    }

    function text(element: Element): string {
      return element?.textContent.replace(/\s+/g, ' ').trim();
    }

    afterEach(fakeAsync(() => {
      TestBed.inject(MatDialog).closeAll();
      tick(500);
    }));

    function menuItems(): string[] {
      return Array.from(
        document.querySelectorAll('.sna-node-menu [mat-menu-item] .mat-mdc-menu-item-text')
      ).map(text);
    }

    function clickNode(node: string): void {
      canvas().nodeClick.emit({ id: Number(node), x: 40, y: 40 });
      tick(500);
      fixture.detectChanges();
    }

    it('opens a menu on a team that focuses it, rings it, and clears from the menu or the X', fakeAsync(() => {
      fixture.detectChanges();
      tick(0);
      settle(loads[0], written);
      expect(text(fixture.nativeElement.querySelector('.conversation-hint'))).toContain(
        'Select a line'
      );
      clickNode('10');
      expect(text(document.querySelector('.sna-node-menu .node-menu-heading'))).toEqual('Team 10');
      expect(menuItems()).toEqual(['Focus', 'View ties', 'View conversations']);
      document.querySelector<HTMLElement>('.sna-node-menu .node-focus').click();
      tick(500);
      fixture.detectChanges();
      expect(component.selected()).toEqual(10);
      const frame = fixture.nativeElement.querySelector('.graph-frame');
      expect(text(frame.querySelector('.focus-label'))).toContain('Focused on Team 10');
      // The drawing rings the focused team; see the canvas spec.
      expect(canvas().focused()).toEqual(10);
      expect(canvas().network()).toBe(component.shown());
      // A second click on the focused team offers to clear it
      clickNode('10');
      expect(menuItems()).toEqual(['Clear focus', 'View ties', 'View conversations']);
      document.querySelector<HTMLElement>('.sna-node-menu .node-clear-focus').click();
      tick(500);
      fixture.detectChanges();
      expect(component.selected()).toBeNull();
      expect(canvas().focused()).toBeNull();
      component.focus(11);
      fixture.detectChanges();
      frame.querySelector('.clear-focus').click();
      fixture.detectChanges();
      expect(component.selected()).toBeNull();
      expect(frame.querySelector('.clear-focus')).toBeNull();
    }));

    it("opens the same menu from a team's name in the table", fakeAsync(() => {
      fixture.detectChanges();
      tick(0);
      settle(loads[0], written);
      const name = Array.from<HTMLButtonElement>(
        fixture.nativeElement.querySelectorAll('table button.team')
      ).find((button) => text(button) === 'Team 12');
      name.click();
      tick(500);
      fixture.detectChanges();
      expect(text(document.querySelector('.sna-node-menu .node-menu-heading'))).toEqual('Team 12');
      document.querySelector<HTMLElement>('.sna-node-menu .node-focus').click();
      tick(500);
      expect(component.selected()).toEqual(12);
    }));

    it('lists every conversation of a team, by direction and by classmate', fakeAsync(() => {
      fixture.detectChanges();
      tick(0);
      settle(loads[0], written);
      clickNode('10');
      document.querySelector<HTMLElement>('.sna-node-menu .node-conversations').click();
      tick(500);
      fixture.detectChanges();
      const dialog = document.querySelector('node-conversation-dialog');
      expect(text(dialog.querySelector('h2'))).toEqual('Conversations of Team 10');
      const groups = () => Array.from(dialog.querySelectorAll<HTMLElement>('.group'));
      const replies = () => Array.from(dialog.querySelectorAll('.exchange .reply .text')).map(text);
      const choices = () =>
        groups().map((group) =>
          [
            text(group.querySelector('.group-label')),
            text(group.querySelector('.group-count'))
          ].join(' ')
        );
      expect(choices()).toEqual(['All replies 3', 'Replies by Team 10 1', 'Replies to Team 10 2']);
      expect(replies()).toEqual(['Text of post 2', 'Text of post 3', 'Text of post 4']);
      groups()[2].click();
      fixture.detectChanges();
      expect(replies()).toEqual(['Text of post 2', 'Text of post 4']);
      expect(groups()[2].getAttribute('aria-pressed')).toEqual('true');
      dialog.querySelectorAll<HTMLElement>('.grouping button')[1].click();
      fixture.detectChanges();
      expect(choices()).toEqual(['All replies 3', 'Team 11 2', 'Team 12 1']);
      groups()[2].click();
      fixture.detectChanges();
      expect(replies()).toEqual(['Text of post 4']);
      expect(Array.from(dialog.querySelectorAll('.direction')).map(text)).toEqual([
        'Team 12 replying to Team 10'
      ]);
    }));

    it('opens the replies of a line selected on the drawing', fakeAsync(() => {
      fixture.detectChanges();
      tick(0);
      settle(loads[0], written);
      canvas().edgeClick.emit({ from: 12, to: 10 });
      const dialog = open();
      expect(text(dialog.querySelector('h2'))).toEqual('Team 12 replying to Team 10');
      expect(text(dialog.querySelector('.reply .text'))).toEqual('Text of post 4');
    }));

    it('closes its dialog when the view goes away, so the page behind is not left hidden', fakeAsync(() => {
      fixture.detectChanges();
      tick(0);
      settle(loads[0], written);
      component.openConversation(12, 10);
      open();
      const root = TestBed.inject(MatDialog);
      expect(root.openDialogs.length).toEqual(1);
      fixture.destroy();
      tick(500);
      expect(root.openDialogs.length).toEqual(0);
      expect(document.querySelector('edge-conversation-dialog')).toBeNull();
    }));

    it('closes its dialog when full screen ends, which would otherwise take focus out of it', fakeAsync(() => {
      fixture.detectChanges();
      tick(0);
      settle(loads[0], written);
      component.openConversation(12, 10);
      open();
      canvas().fullscreenChange.emit(false);
      tick(500);
      expect(document.querySelector('edge-conversation-dialog')).toBeNull();
    }));

    it('says which listed posts the teacher hid from students', fakeAsync(() => {
      fixture.detectChanges();
      tick(0);
      settle(loads[0], {
        ...written,
        annotations: [
          {
            type: 'inappropriateFlag',
            studentWorkId: 4,
            serverSaveTime: 9,
            data: { action: 'Delete' }
          }
        ]
      });
      component.openConversation(12, 10);
      const dialog = open();
      expect(dialog.querySelectorAll('.reply .hidden-post').length).toEqual(1);
      expect(dialog.querySelectorAll('.answered .hidden-post').length).toEqual(0);
    }));

    it('marks a reply hidden through the root of its thread apart from one hidden itself', fakeAsync(() => {
      fixture.detectChanges();
      tick(0);
      settle(loads[0], {
        ...written,
        annotations: [
          {
            type: 'inappropriateFlag',
            studentWorkId: 1,
            serverSaveTime: 9,
            data: { action: 'Delete' }
          }
        ]
      });
      component.openConversation(10, 11);
      const dialog = open();
      expect(text(dialog.querySelector('.reply .hidden-post'))).toEqual(
        'Hidden from students with its thread'
      );
      expect(text(dialog.querySelector('.answered .hidden-post'))).toEqual(
        'Hidden from students with its thread'
      );
    }));

    it('leaves the whole network visible when asked to focus an unavailable participant', fakeAsync(() => {
      fixture.detectChanges();
      tick(0);
      settle(loads[0], written);
      component.focus(99);
      fixture.detectChanges();
      expect(component.selected()).toBeNull();
      expect(component.shown()).toBe(component.network());
      expect(fixture.nativeElement.querySelector('.clear-focus')).toBeNull();
    }));

    it('puts its dialogs where a full-screen network still shows them', fakeAsync(() => {
      fixture.detectChanges();
      tick(0);
      settle(loads[0], written);
      const overlays = fixture.debugElement.injector.get(OverlayContainer);
      expect(overlays).toEqual(jasmine.any(FullscreenOverlayContainer));
      // The application's own overlay is left alone.
      expect(TestBed.inject(OverlayContainer)).not.toBe(overlays);
      component.openConversation(12, 10);
      const dialog = open();
      expect(overlays.getContainerElement().contains(dialog)).toBeTrue();
    }));
  });

  describe('beside the drawing', () => {
    function frame(): HTMLElement {
      return fixture.nativeElement.querySelector('.graph-frame');
    }

    it('lets the participant change before opening the fullscreen action menu', fakeAsync(() => {
      fixture.detectChanges();
      tick(0);
      settle(loads[0], three);
      expect(frame().querySelector('.node-picker')).toBeNull();
      canvas().fullscreen.set(true);
      fixture.detectChanges();
      const picker: HTMLSelectElement = frame().querySelector('.node-picker');
      for (const value of ['10', '11']) {
        picker.value = value;
        picker.dispatchEvent(new Event('change'));
        fixture.detectChanges();
        expect(document.querySelector('.sna-node-menu')).toBeNull();
      }
      (frame().querySelector('.picker-actions') as HTMLButtonElement).click();
      tick(500);
      fixture.detectChanges();
      document.querySelector<HTMLElement>('.sna-node-menu .node-ties').click();
      fixture.detectChanges();
      tick(500);
      expect(frame().querySelector('.tie-panel-title').textContent).toContain('Team 11');
      expect(document.activeElement).toBe(frame().querySelector('.tie-panel-title'));
      const tie = frame().querySelector<HTMLButtonElement>('.tie-entry');
      tie.click();
      tick(500);
      fixture.detectChanges();
      const dialog = TestBed.inject(MatDialog).openDialogs[0];
      expect(dialog).toBeDefined();
      dialog.close();
      tick(500);
      expect(document.activeElement).toBe(tie);
    }));

    it('keeps the figures and the table when the browser cannot draw the network', fakeAsync(() => {
      fixture.detectChanges();
      tick(0);
      settle(loads[0], three);
      canvas().renderFailed.set(true);
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('network-summary')).not.toBeNull();
      expect(fixture.nativeElement.querySelectorAll('table.metrics tbody tr').length).toEqual(3);
      component.setDirected(false);
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelectorAll('table.metrics tbody tr').length).toEqual(3);
      expect(exportItem('.export-gexf').disabled).toBeFalse();
    }));

    it('lists reciprocal ties individually, then combines them in the WebGL fallback', fakeAsync(() => {
      fixture.detectChanges();
      tick(0);
      settle(loads[0], three);
      const trigger = Array.from(fixture.nativeElement.querySelectorAll('button.team')).find(
        (button: HTMLButtonElement) => button.textContent.trim() === 'Team 11'
      ) as HTMLButtonElement;
      trigger.click();
      tick(500);
      fixture.detectChanges();
      document.querySelector<HTMLElement>('.sna-node-menu .node-ties').click();
      fixture.detectChanges();
      tick(500);
      const entries = () =>
        Array.from(fixture.nativeElement.querySelectorAll('.tie-entry')).map(
          (button: HTMLButtonElement) => button.textContent.trim()
        );
      expect(entries()).toEqual([
        'Incoming from Team 10 (weight 1)',
        'Outgoing to Team 10 (weight 1)'
      ]);
      canvas().renderFailed.set(true);
      component.setDirected(false);
      fixture.detectChanges();
      expect(entries()).toEqual(['Undirected with Team 10 (weight 2)']);
      component.focus(12);
      fixture.detectChanges();
      expect(entries()).toEqual([]);
      expect(fixture.nativeElement.querySelector('.tie-panel').textContent).toContain(
        'No ties for this participant in the displayed network'
      );
    }));

    it('does not move focus to the ties once the view has gone away', fakeAsync(() => {
      fixture.detectChanges();
      tick(0);
      settle(loads[0], three);
      flush();
      const hostElement: HTMLElement = fixture.nativeElement;
      component.showTies(11);
      fixture.destroy();
      const lookup = spyOn(hostElement, 'querySelector').and.callThrough();
      tick();
      expect(lookup).not.toHaveBeenCalled();
    }));
  });

  describe('a team that moved during the discussion', () => {
    const moved: DiscussionSnapshot = {
      posts: [
        {
          id: 1,
          workgroupId: 10,
          periodId: 1,
          nodeId: 'node1',
          componentId: 'discussion',
          serverSaveTime: 1,
          studentData: { isSubmit: true }
        },
        {
          id: 2,
          workgroupId: 11,
          periodId: 1,
          nodeId: 'node1',
          componentId: 'discussion',
          serverSaveTime: 2,
          studentData: {
            isSubmit: true,
            componentStateIdReplyingTo: 1,
            directReplyToComponentStateId: 1
          }
        },
        {
          id: 3,
          workgroupId: 10,
          periodId: 2,
          nodeId: 'node1',
          componentId: 'discussion',
          serverSaveTime: 3,
          studentData: { isSubmit: true }
        }
      ],
      annotations: [],
      roster: [
        { workgroupId: 10, periodId: 2, userIds: [5] },
        { workgroupId: 11, periodId: 1, userIds: [6] }
      ],
      students: [
        { userId: 5, periodId: 2, workgroupId: 10 },
        { userId: 6, periodId: 1, workgroupId: 11 }
      ]
    };

    it('says why density is not given over all periods, and gives it for one period', fakeAsync(() => {
      fixture.componentRef.setInput('periodId', -1);
      fixture.detectChanges();
      tick(0);
      settle(loads[0], moved);
      expect(component.analysis().whole.density).toBeNull();
      expect(fixture.nativeElement.querySelector('.period-conflicts').textContent).toContain(
        'more than one period'
      );
      component.advancedOpen.set(true);
      fixture.detectChanges();
      const withheld = fixture.nativeElement.querySelectorAll('network-advanced .census-withheld');
      expect(withheld.length).toEqual(2);
      expect(fixture.nativeElement.querySelector('network-advanced .dyads')).toBeNull();
      expect(fixture.nativeElement.querySelector('network-advanced .triads')).toBeNull();
      fixture.componentRef.setInput('periodId', 1);
      fixture.detectChanges();
      tick(600);
      settle(loads[loads.length - 1], moved);
      expect(component.analysis().whole.density).toEqual(0.5);
      expect(fixture.nativeElement.querySelector('.period-conflicts')).toBeNull();
      expect(fixture.nativeElement.querySelector('network-advanced .census-withheld')).toBeNull();
      expect(fixture.nativeElement.querySelector('network-advanced .dyads').textContent).toContain(
        'same period'
      );
      flush();
    }));
  });

  describe('time window', () => {
    const day = (date: number, hour = 0, minute = 0) =>
      new Date(2026, 10, date, hour, minute).getTime();
    const timed: DiscussionSnapshot = {
      posts: [
        {
          id: 9,
          workgroupId: 99,
          periodId: 1,
          nodeId: 'node1',
          componentId: 'discussion',
          serverSaveTime: day(9),
          studentData: { isSubmit: true }
        },
        {
          id: 1,
          workgroupId: 10,
          periodId: 1,
          nodeId: 'node1',
          componentId: 'discussion',
          serverSaveTime: day(10),
          studentData: { isSubmit: true }
        },
        {
          id: 2,
          workgroupId: 11,
          periodId: 1,
          nodeId: 'node1',
          componentId: 'discussion',
          serverSaveTime: day(12),
          studentData: {
            isSubmit: true,
            componentStateIdReplyingTo: 1,
            directReplyToComponentStateId: 1
          }
        }
      ],
      annotations: [],
      roster: [
        { workgroupId: 10, periodId: 1, userIds: [5] },
        { workgroupId: 11, periodId: 1, userIds: [6] }
      ],
      students: [
        { userId: 5, periodId: 1, workgroupId: 10 },
        { userId: 6, periodId: 1, workgroupId: 11 }
      ]
    };
    const element = (selector: string) => fixture.nativeElement.querySelector(selector);
    const type = (selector: string, value: string) => {
      const input: HTMLInputElement = element(selector);
      input.value = value;
      input.dispatchEvent(new Event('input'));
      fixture.detectChanges();
    };
    const click = (selector: string) => {
      element(selector).click();
      fixture.detectChanges();
    };
    const text = (selector: string) => element(selector)?.textContent;
    const load = () => {
      fixture.detectChanges();
      tick(0);
      settle(loads[0], timed);
    };

    it('applies the typed range only when asked', fakeAsync(() => {
      load();
      expect(text('.applied-window')).toContain('Showing the whole discussion.');
      expect(element('.apply-window').getAttribute('aria-disabled')).toBe('true');
      type('.window-start', '2026-11-11T08:30');
      expect(component.timeWindow()).toEqual({ start: null, end: null });
      expect(element('.apply-window').getAttribute('aria-disabled')).toBeNull();
      click('.apply-window');
      expect(component.timeWindow()).toEqual({ start: day(11, 8, 30), end: null });
      expect(text('.applied-window')).toContain('from 2026-11-11 08:30 on');
      expect(element('.window-start').value).toEqual('2026-11-11T08:30');
      expect(element('.apply-window').getAttribute('aria-disabled')).toBe('true');
      flush();
    }));

    it('counts only replies saved in the range, which may answer a post from before it', fakeAsync(() => {
      load();
      expect(component.network().coverage.counted).toEqual(1);
      expect(text('.window-note')).toBeUndefined();
      type('.window-start', '2026-11-11T00:00');
      click('.apply-window');
      expect(component.network().coverage.counted).toEqual(1);
      expect(component.network().nodes.find((n: any) => n.id === 10).posts).toEqual(0);
      expect(text('.window-note')).toContain('saved in this range');
      type('.window-end', '2026-11-12T00:00');
      click('.apply-window');
      expect(component.network().coverage.replies).toEqual(0);
      click('.whole-discussion');
      expect(component.timeWindow()).toEqual({ start: null, end: null });
      expect(element('.window-start').value).toEqual('');
      expect(element('.window-end').value).toEqual('');
      expect(component.network().coverage.counted).toEqual(1);
      flush();
    }));

    it('keeps every node of the whole discussion, so the denominators do not move', fakeAsync(() => {
      load();
      const whole = component.analysis().whole;
      type('.window-start', '2026-11-11T00:00');
      click('.apply-window');
      // Workgroup 99 left the class and posted only before the range.
      const departed = component.network().nodes.find((n: any) => n.id === 99);
      expect(departed).toEqual(jasmine.objectContaining({ departed: true, posts: 0 }));
      expect(component.analysis().whole.nodes).toEqual(whole.nodes);
      expect(component.analysis().whole.density).toEqual(whole.density);
      flush();
    }));

    it('describes the full summary and both export scopes when the graph is focused', fakeAsync(() => {
      load();
      component.focus(99);
      fixture.detectChanges();
      expect(component.shown().nodes.length).toBe(1);
      expect(text('.summary-scope')).toContain('3 nodes');
      expect(exportItem('.export-gexf .export-scope').textContent).toContain('3 nodes');
      expect(exportItem('.export-suite .export-scope').textContent).toMatch(
        /3 team nodes and\s+2 student nodes/
      );
      flush();
    }));

    it('clears focus when the active-participant filter excludes it and keeps the filter focused', fakeAsync(() => {
      load();
      component.filtersOpen.set(true);
      fixture.detectChanges();
      component.focus(99);
      fixture.detectChanges();
      type('.window-start', '2026-11-11T00:00');
      click('.apply-window');
      expect(component.selected()).toBe(99);
      element('.active-only input').focus();
      click('.active-only input');
      expect(component.selected()).toBeNull();
      expect(component.shown()).toBe(component.network());
      expect(document.activeElement).toBe(element('.active-only input'));
      expect(text('.focus-status')).toContain('Showing the full filtered network.');
      click('.whole-discussion');
      expect(component.selected()).toBeNull();
      flush();
    }));

    it('clears focus when a new time range filters out the focused participant', fakeAsync(() => {
      load();
      component.filtersOpen.set(true);
      fixture.detectChanges();
      type('.window-start', '2026-11-09T00:00');
      click('.apply-window');
      click('.active-only input');
      component.focus(99);
      fixture.detectChanges();
      expect(component.selected()).toBe(99);
      type('.window-start', '2026-11-11T00:00');
      element('.apply-window').focus();
      click('.apply-window');
      expect(component.shown()).toBe(component.network());
      expect(document.activeElement).toBe(element('.apply-window'));
      expect(text('.focus-status')).toContain('Showing the full filtered network.');
      click('.whole-discussion');
      expect(component.selected()).toBeNull();
      flush();
    }));

    it('offers to count only the teams or students active in the range, and only with a range', fakeAsync(() => {
      load();
      expect(element('.active-only')).toBeNull();
      type('.window-start', '2026-11-11T00:00');
      click('.apply-window');
      expect(component.network().nodes.length).toEqual(3);
      click('.active-only input');
      expect(component.activeOnly()).toBeTrue();
      // Workgroup 99 posted only before the range.
      expect(component.network().nodes.map((n: any) => n.id)).toEqual([10, 11]);
      expect(text('.window-note')).toContain('Only the teams or students');
      click('.whole-discussion');
      expect(element('.active-only')).toBeNull();
      expect(component.network().nodes.length).toEqual(3);
      flush();
    }));

    it('still draws the view when no one was active in the range', fakeAsync(() => {
      load();
      type('.window-start', '2026-11-20T00:00');
      click('.apply-window');
      click('.active-only input');
      expect(component.network().nodes).toEqual([]);
      expect(component.analysis().whole.density).toBeNull();
      expect(element('.active-only input').checked).toBeTrue();
      expect(text('.window-note')).toContain('Only the teams or students');
      component.advancedOpen.set(true);
      component.timeOpen.set(true);
      fixture.detectChanges();
      expect(element('network-advanced')).not.toBeNull();
      flush();
    }));

    it('offers the recorded-authors-only check when only the post a reply answers was inferred', fakeAsync(() => {
      fixture.detectChanges();
      tick(0);
      const recordedReply = {
        ...timed,
        posts: timed.posts.map((post: any) =>
          post.id === 2
            ? { ...post, studentData: { ...post.studentData, authorUserIds: [6] } }
            : post
        )
      };
      settle(loads[0], recordedReply);
      type('.window-start', '2026-11-11T00:00');
      click('.apply-window');
      const authorship = component.units().students.authorship;
      expect(authorship.postSources.inferred).toEqual(0);
      expect(authorship.targetSources.inferred).toEqual(1);
      expect(element('.recorded-only')).not.toBeNull();
      flush();
    }));

    it('offers the recorded-authors-only check when some authors were inferred', fakeAsync(() => {
      load();
      component.setUnit('student');
      fixture.detectChanges();
      expect(component.units().students.edges.length).toEqual(1);
      expect(element('.recorded-only-note')).toBeNull();
      click('.recorded-only input');
      expect(component.recordedAuthorsOnly()).toBeTrue();
      expect(component.units().students.edges.length).toEqual(0);
      expect(component.units().teams.edges.length).toEqual(1);
      expect(text('.recorded-only-note')).toContain('credited to no student');
      // Still offered while it is on: the sources stay inferred, so the inference is still counted.
      expect(element('.recorded-only')).not.toBeNull();
      flush();
    }));

    it('refuses a range that ends before it starts and says which range is applied', fakeAsync(() => {
      load();
      type('.window-start', '2026-11-11T00:00');
      click('.apply-window');
      type('.window-end', '2026-11-10T12:00');
      click('.apply-window');
      expect(text('.window-error')).toContain('must be before its end');
      expect(element('.window-end').getAttribute('aria-invalid')).toEqual('true');
      expect(component.timeWindow()).toEqual({ start: day(11), end: null });
      expect(text('.applied-window')).toContain('from 2026-11-11 00:00 on');
      type('.window-start', '2026-11-09T00:00');
      expect(component.timeWindow()).toEqual({ start: day(11), end: null });
      type('.window-end', '2026-11-13T00:00');
      click('.apply-window');
      expect(text('.window-error')).toBeUndefined();
      expect(component.timeWindow()).toEqual({ start: day(9), end: day(13) });
      flush();
    }));

    it('builds the time section only once it is opened', fakeAsync(() => {
      load();
      expect(element('network-time')).toBeNull();
      const details: HTMLDetailsElement = element('details.time');
      details.open = true;
      details.dispatchEvent(new Event('toggle'));
      fixture.detectChanges();
      expect(text('.latency-overall')).toContain('half came within 2 d of');
      expect(text('.thread-size')).toContain('Threads: 2.');
      flush();
    }));

    it('exports the dynamic file from its own button and says what it holds', fakeAsync(() => {
      load();
      spyOn(exporter(), 'exportGexf');
      expect(exportItem('.dynamic-note').textContent).toContain('Treat them as identifying');
      exportItem('.export-gexf-dynamic').click();
      expect(exporter().exportGexf).toHaveBeenCalledWith(true);
      tick(600);
      type('.window-start', '2026-11-11T00:00');
      click('.apply-window');
      const description = exporter().describeExport(component.network(), true);
      expect(description).toContain(`from ${new Date(day(11)).toISOString()}`);
      expect(description).toContain('Dynamic: each edge exists from its first reply');
      expect(description).toContain('treat this file as identifying');
      expect(exporter().describeExport(component.network(), false)).toContain('Static:');
      flush();
    }));
    it('keeps each node where it was when the range moves', fakeAsync(() => {
      load();
      const x = () => component.positions().getNodeAttribute('10', 'x');
      const before = x();
      type('.window-start', '2026-11-13T00:00');
      click('.apply-window');
      expect(component.network().edges.length).toEqual(0);
      expect(x()).toEqual(before);
      flush();
    }));

    it('decides whether the units are the same on the whole discussion', fakeAsync(() => {
      fixture.componentRef.setInput('componentContent', { isAuthorRecordingEnabled: true });
      fixture.detectChanges();
      tick(0);
      // Post 0 records an empty author list, so its author is not known.
      settle(loads[0], {
        ...timed,
        posts: [
          {
            id: 0,
            workgroupId: 10,
            periodId: 1,
            nodeId: 'node1',
            componentId: 'discussion',
            serverSaveTime: day(9),
            studentData: { isSubmit: true, authorUserIds: [] }
          },
          ...timed.posts.filter((p: any) => p.id !== 9)
        ]
      });
      expect(component.sameNetwork()).toBeFalse();
      type('.window-start', '2026-11-11T00:00');
      click('.apply-window');
      expect(component.sameNetwork()).toBeFalse();
      expect(element('mat-button-toggle-group.unit')).not.toBeNull();
      flush();
    }));
    it('offers only the team network when no team recorded who wrote a post', fakeAsync(() => {
      fixture.detectChanges();
      tick(0);
      settle(loads[0], {
        ...timed,
        posts: [
          {
            id: 0,
            workgroupId: 10,
            periodId: 1,
            nodeId: 'node1',
            componentId: 'discussion',
            serverSaveTime: day(9),
            studentData: { isSubmit: true, authorUserIds: [] }
          },
          ...timed.posts.filter((p: any) => p.id !== 9)
        ]
      });
      expect(component.sameNetwork()).toBeFalse();
      expect(element('mat-button-toggle-group.unit')).toBeNull();
      expect(component.network().unit).toEqual('team');
      flush();
    }));
  });
  describe('combining discussions', () => {
    const element = (selector: string) => fixture.nativeElement.querySelector(selector);
    const openMerge = () => {
      const details: HTMLDetailsElement = element('details.merge');
      details.open = true;
      details.dispatchEvent(new Event('toggle'));
      fixture.detectChanges();
    };

    it('offers the other discussions of the unit only once its section is opened', fakeAsync(() => {
      fixture.detectChanges();
      tick(0);
      settle(loads[0]);
      expect(fixture.nativeElement.querySelectorAll('.merge-option').length).toEqual(0);
      openMerge();
      const options = Array.from<HTMLElement>(
        fixture.nativeElement.querySelectorAll('.merge-option')
      ).map((option) => option.textContent.trim());
      expect(options).toEqual(['1.2: Two (1)']);
      flush();
    }));

    it('still lists the discussions when a step holds a component type it cannot look up', fakeAsync(() => {
      (TestBed.inject(ProjectService) as any).componentHasWork = () => {
        throw new TypeError('no service for this type');
      };
      fixture.detectChanges();
      tick(0);
      settle(loads[0]);
      openMerge();
      const options = Array.from<HTMLElement>(
        fixture.nativeElement.querySelectorAll('.merge-option')
      ).map((option) => option.textContent.trim());
      expect(options).toEqual(['1.2: Two (2)']);
      flush();
    }));

    it('loads every component of the combined discussions once and says it combines them', fakeAsync(() => {
      fixture.detectChanges();
      tick(0);
      settle(loads[0]);
      expect(loadedRefs[0]).toEqual([{ nodeId: 'node1', componentId: 'discussion' }]);
      expect(element('.combined-note')).toBeNull();
      openMerge();
      element('.merge-option input').click();
      fixture.detectChanges();
      tick(0);
      expect(loads.length).toEqual(2);
      expect(loadedRefs[1]).toEqual([
        { nodeId: 'node1', componentId: 'discussion' },
        { nodeId: 'node2', componentId: 'second' }
      ]);
      settle(loads[1]);
      expect(element('.combined-note').textContent).toContain('combines 2 discussions');
      expect(exporter().fileStem()).toEqual('reply-network-discussion-combined');
      expect(exporter().describeExport(component.network(), false)).toContain(
        'Discussions combined: 2'
      );
      // A post of the combined discussion now reloads the network too.
      studentWork.next({ studentWork: { nodeId: 'node2', componentId: 'second' } });
      tick(600);
      expect(loads.length).toEqual(3);
      settle(loads[2]);
      element('.merge-option input').click();
      fixture.detectChanges();
      tick(0);
      expect(loadedRefs[3]).toEqual([{ nodeId: 'node1', componentId: 'discussion' }]);
      settle(loads[3]);
      expect(element('.combined-note')).toBeNull();
      expect(exporter().fileStem()).toEqual('reply-network-discussion');
      flush();
    }));

    it('builds the full export from the snapshot on screen and the filters applied', fakeAsync(() => {
      fixture.detectChanges();
      tick(0);
      settle(loads[0]);
      expect(exportItem('.export-suite').disabled).toBeFalse();
      const files = exporter().suiteFiles(false, new Date(0));
      expect(files.map((file: any) => file.name)).toContain('reply-events.csv');
      const nodes = files.find((file: any) => file.name === 'team-nodes.csv').content;
      expect(nodes.trimEnd().split('\r\n').length).toEqual(2);
      const metadata = JSON.parse(files.find((file: any) => file.name === 'metadata.json').content);
      expect(metadata.filters.period).toEqual('');
      expect(metadata.runId).toEqual(804);
      expect(metadata.discussions).toEqual([
        jasmine.objectContaining({
          nodeId: 'node1',
          componentId: 'discussion',
          step: '1.1: One (1)'
        })
      ]);
      expect(element('.suite-note').textContent).toContain('both units');
      flush();
    }));

    it('will not export everything after a reload fails', fakeAsync(() => {
      fixture.detectChanges();
      tick(0);
      settle(loads[0]);
      savedAnnotations.next({ type: 'inappropriateFlag' });
      tick(600);
      loads[1].error(new Error('offline'));
      tick(600);
      fixture.detectChanges();
      spyOn(exporter(), 'suiteFiles');
      expect(exportItem('.export-suite').disabled).toBeTrue();
      exporter().exportSuite();
      expect(exporter().suiteFiles).not.toHaveBeenCalled();
      flush();
    }));
    it('will not export while the posts of a changed combination are loading', fakeAsync(() => {
      fixture.detectChanges();
      tick(0);
      settle(loads[0]);
      openMerge();
      element('.merge-option input').click();
      fixture.detectChanges();
      tick(0);
      expect(component.combining()).toBeTrue();
      expect(element('.combining-note')).not.toBeNull();
      expect(element('.combined-note')).toBeNull();
      expect(exportItem('.export-suite').disabled).toBeTrue();
      // The descriptions follow the network on screen, not the boxes ticked.
      expect(exporter().describeExport(component.network(), false)).not.toContain(
        'Discussions combined'
      );
      expect(exporter().fileStem()).toEqual('reply-network-discussion');
      settle(loads[1]);
      expect(component.combining()).toBeFalse();
      expect(exportItem('.export-suite').disabled).toBeFalse();
      expect(exporter().fileStem()).toEqual('reply-network-discussion-combined');
      flush();
    }));

    describe('a discussion whose posts the graded one already shows', () => {
      const graded = { nodeId: 'node1', componentId: 'discussion' };
      const second = { nodeId: 'node2', componentId: 'second' };
      const described = () => {
        const files = exporter().suiteFiles(false, new Date(0));
        const metadata = JSON.parse(
          files.find((file: any) => file.name === 'metadata.json').content
        );
        return metadata.discussions.map((discussion: any) => ({
          nodeId: discussion.nodeId,
          componentId: discussion.componentId
        }));
      };
      const frozenForArchive = () => {
        spyOn(exporter(), 'suiteFiles').and.throwError('stop before saving');
        spyOn(console, 'error');
        exporter().exportSuite();
        peerGroupLoads[0].load.next(new Map());
        const [, , , used] = exporter().suiteFiles.calls.mostRecent().args;
        return used.loaded.discussions.map((discussion: any) => discussion.componentId);
      };

      beforeEach(() => {
        fixture.componentRef.setInput('componentContent', { connectedComponents: [second] });
      });

      it('describes the discussion once it is added, without loading the same posts again', fakeAsync(() => {
        fixture.detectChanges();
        tick(0);
        expect(loadedRefs[0]).toEqual([graded, second]);
        settle(loads[0]);
        openMerge();
        element('.merge-option input').click();
        fixture.detectChanges();
        tick(0);
        expect(loads.length).toEqual(1);
        expect(component.combining()).toBeFalse();
        expect(exportItem('.export-suite').disabled).toBeFalse();
        expect(element('.combined-note').textContent).toContain('combines 2 discussions');
        expect(exporter().fileStem()).toEqual('reply-network-discussion-combined');
        expect(exporter().gexfContent(false, new Date(0), false)).toContain(
          'Discussions combined: 2'
        );
        expect(described()).toEqual([graded, second]);
        expect(frozenForArchive()).toEqual(['discussion', 'second']);
        flush();
      }));

      it('stops describing the discussion once it is removed, without loading again', fakeAsync(() => {
        fixture.detectChanges();
        tick(0);
        settle(loads[0]);
        openMerge();
        element('.merge-option input').click();
        fixture.detectChanges();
        tick(0);
        expect(component.loadedDiscussions().length).toEqual(2);
        element('.merge-option input').click();
        fixture.detectChanges();
        tick(0);
        expect(loads.length).toEqual(1);
        expect(component.combining()).toBeFalse();
        expect(element('.combined-note')).toBeNull();
        expect(exporter().fileStem()).toEqual('reply-network-discussion');
        expect(exporter().gexfContent(false, new Date(0), false)).not.toContain(
          'Discussions combined'
        );
        expect(described()).toEqual([graded]);
        expect(frozenForArchive()).toEqual(['discussion']);
        flush();
      }));
    });

    it('describes the choice made while the posts it needs were loading, once they arrive', fakeAsync(() => {
      fixture.detectChanges();
      tick(0);
      settle(loads[0]);
      // The graded discussion starts showing the second one's posts, which are then fetched.
      fixture.componentRef.setInput('componentContent', {
        connectedComponents: [{ nodeId: 'node2', componentId: 'second' }]
      });
      fixture.detectChanges();
      tick(0);
      expect(loads.length).toEqual(2);
      openMerge();
      element('.merge-option input').click();
      fixture.detectChanges();
      tick(0);
      // The same components, so no further load; the one in flight still decides.
      expect(loads.length).toEqual(2);
      expect(component.combining()).toBeTrue();
      expect(exportItem('.export-suite').disabled).toBeTrue();
      expect(exporter().fileStem()).toEqual('reply-network-discussion');
      expect(component.loadedDiscussions().length).toEqual(1);
      settle(loads[1]);
      expect(component.combining()).toBeFalse();
      expect(exportItem('.export-suite').disabled).toBeFalse();
      expect(exporter().fileStem()).toEqual('reply-network-discussion-combined');
      const files = exporter().suiteFiles(false, new Date(0));
      const metadata = JSON.parse(files.find((file: any) => file.name === 'metadata.json').content);
      expect(metadata.discussions.map((discussion: any) => discussion.componentId)).toEqual([
        'discussion',
        'second'
      ]);
      flush();
    }));

    it('reads the peer groups first, freezes the data when asked, and reports a failure', fakeAsync(() => {
      fixture.detectChanges();
      tick(0);
      settle(loads[0]);
      spyOn(exporter(), 'suiteFiles').and.throwError('no workgroup');
      spyOn(console, 'error');
      exporter().exportSuite();
      fixture.detectChanges();
      expect(peerGroupLoads.map((load) => load.tag)).toEqual(['pairs']);
      expect(exportItem('.export-suite').disabled).toBeTrue();
      // A reload while the groups load does not change what is exported.
      const frozen = component.loaded();
      savedAnnotations.next({ type: 'inappropriateFlag' });
      tick(600);
      settle(loads[1], { ...snapshot, posts: [] });
      peerGroupLoads[0].load.next(new Map([[10, 1]]));
      fixture.detectChanges();
      const [, , groupings, used] = exporter().suiteFiles.calls.mostRecent().args;
      expect(groupings).toEqual([{ tag: 'pairs', name: 'Pairs', groupOf: new Map([[10, 1]]) }]);
      expect(used.loaded).toBe(frozen);
      expect(element('.export-error')).not.toBeNull();
      expect(exportItem('.export-suite').disabled).toBeFalse();
      flush();
    }));
    it('lists a peer grouping whose groups cannot be read and still exports', fakeAsync(() => {
      fixture.detectChanges();
      tick(0);
      settle(loads[0]);
      spyOn(exporter(), 'suiteFiles').and.throwError('stop before saving');
      spyOn(console, 'error');
      exporter().exportSuite();
      peerGroupLoads[0].load.error(new Error('offline'));
      const [, , groupings] = exporter().suiteFiles.calls.mostRecent().args;
      expect(groupings).toEqual([{ tag: 'pairs', name: 'Pairs', groupOf: null }]);
      expect(exporter().exporting()).toBeFalse();
      flush();
    }));

    it('says so when a GEXF file cannot be built, instead of failing silently', fakeAsync(() => {
      fixture.detectChanges();
      tick(0);
      settle(loads[0]);
      spyOn(exporter(), 'saveGexf').and.throwError('no workgroup');
      spyOn(console, 'error');
      exporter().exportGexf();
      fixture.detectChanges();
      expect(element('.export-error')).not.toBeNull();
      flush();
    }));

    it('never lists the discussion being graded among the combined ones', fakeAsync(() => {
      fixture.detectChanges();
      tick(0);
      settle(loads[0]);
      component.combined.set([{ nodeId: 'node1', componentId: 'discussion', title: '' }]);
      expect(component.discussions().length).toEqual(1);
      flush();
    }));
  });

  describe('what it keeps while it cannot use it', () => {
    const post = (
      id: number,
      workgroupId: number,
      nodeId = 'node1',
      componentId = 'discussion'
    ) => ({
      id,
      workgroupId,
      periodId: 1,
      nodeId,
      componentId,
      componentType: 'Discussion',
      serverSaveTime: 100 + id,
      studentData: {
        isSubmit: true,
        componentStateIdReplyingTo: 1,
        directReplyToComponentStateId: 1
      }
    });
    const pendingPosts = () => component['loader']['pending'].posts.length;
    const retryButton = (): HTMLButtonElement => fixture.nativeElement.querySelector('.retry-load');

    function open(): void {
      liveRoster = { roster: three.roster, students: three.students };
      fixture.detectChanges();
      tick(0);
      settle(loads[0], three);
    }

    it('leaves out a post of a discussion removed before its batch was merged', fakeAsync(() => {
      open();
      component.combined.set([{ nodeId: 'node2', componentId: 'second', title: '' }]);
      fixture.detectChanges();
      tick(0);
      settle(loads[1], three);
      expect(component.loadedDiscussions().length).toEqual(2);
      // Team 12 replies in the combined discussion to the top-level post it imports.
      studentWork.next({ studentWork: post(20, 12, 'node2', 'second') });
      studentWork.next({ studentWork: post(21, 11) });
      component.combined.set([]);
      fixture.detectChanges();
      tick(0);
      expect(loads.length).toEqual(3);
      tick(600);
      settle(loads[2], three);
      const replies = component.scope().replies.map((event: any) => event.reply.id);
      expect(replies).toContain(21);
      expect(replies).not.toContain(20);
      expect(component.loadedDiscussions().length).toEqual(1);
      const team12 = component.network().edges.find((edge: any) => edge.source === 12);
      expect(team12.weight).toEqual(1);
      const files = exporter().suiteFiles(false, new Date(0));
      const metadata = JSON.parse(files.find((file: any) => file.name === 'metadata.json').content);
      expect(metadata.discussions.length).toEqual(1);
      const events = files.find((file: any) => file.name === 'reply-events.csv').content;
      expect(events.trimEnd().split('\r\n').length).toEqual(1 + 4);
      flush();
    }));

    it('keeps nothing while hidden, and still keeps what arrives during the load on showing', fakeAsync(() => {
      open();
      fixture.componentRef.setInput('active', false);
      fixture.detectChanges();
      for (let i = 0; i < 5; i++) {
        studentWork.next({ studentWork: post(30 + i, 12) });
        savedAnnotations.next({ type: 'inappropriateFlag', studentWorkId: 2 });
        tick(600);
      }
      expect(pendingPosts()).toEqual(0);
      expect(component['loader']['pending'].annotations.length).toEqual(0);
      expect(loads.length).toEqual(1);
      fixture.componentRef.setInput('active', true);
      fixture.detectChanges();
      tick(0);
      expect(loads.length).toEqual(2);
      studentWork.next({ studentWork: post(40, 12) });
      tick(600);
      settle(loads[1], three);
      expect(component.scope().replies.map((event: any) => event.reply.id)).toContain(40);
      expect(loads.length).toEqual(2);
      flush();
    }));

    it('loads again on new activity after a reload failed, instead of adding to the old network', fakeAsync(() => {
      open();
      savedAnnotations.next({ type: 'inappropriateFlag' });
      tick(600);
      loads[1].error(new Error('offline'));
      tick(0);
      expect(component.failed()).toBeTrue();
      tick(6000);
      studentWork.next({ studentWork: post(60, 12) });
      tick(600);
      expect(loads.length).toEqual(3);
      expect(component.scope().replies.map((event: any) => event.reply.id)).not.toContain(60);
      settle(loads[2], three);
      expect(component.failed()).toBeFalse();
      flush();
    }));

    it('still retries after a burst of posts that came too soon after the failure', fakeAsync(() => {
      fixture.detectChanges();
      tick(0);
      loads[0].error(new Error('offline'));
      tick(1000);
      for (let i = 0; i < 3; i++) {
        studentWork.next({ studentWork: post(70 + i, 12) });
        tick(600);
      }
      expect(loads.length).toEqual(1);
      tick(3000);
      expect(loads.length).toEqual(2);
      settle(loads[1], three);
      expect(component.failed()).toBeFalse();
      tick(10000);
      expect(loads.length).toEqual(2);
      flush();
    }));

    it('does not queue another download when Try again is pressed during a load', fakeAsync(() => {
      fixture.detectChanges();
      tick(0);
      loads[0].error(new Error('offline'));
      tick(0);
      fixture.detectChanges();
      retryButton().click();
      fixture.detectChanges();
      expect(loads.length).toEqual(2);
      expect(retryButton().disabled).toBeTrue();
      component.retry();
      settle(loads[1], three);
      expect(loads.length).toEqual(2);
      flush();
    }));

    it('can be retried after its first load fails, in an idle class', fakeAsync(() => {
      fixture.detectChanges();
      tick(0);
      loads[0].error(new Error('offline'));
      tick(0);
      fixture.detectChanges();
      expect(component.failed()).toBeTrue();
      expect(component.network()).toBeNull();
      retryButton().click();
      fixture.detectChanges();
      expect(loads.length).toEqual(2);
      settle(loads[1], three);
      expect(component.failed()).toBeFalse();
      expect(component.network().nodes.length).toEqual(3);
      expect(retryButton()).toBeNull();
      flush();
    }));

    it('recovers on its own while the class keeps posting, without keeping their posts', fakeAsync(() => {
      fixture.detectChanges();
      tick(0);
      loads[0].error(new Error('offline'));
      tick(0);
      for (let i = 0; i < 40; i++) {
        studentWork.next({ studentWork: post(50 + i, 12) });
        tick(100);
        expect(pendingPosts()).toBeLessThan(10);
      }
      // Not more often than one load in every few seconds while it keeps failing.
      expect(loads.length).toEqual(1);
      for (let i = 0; i < 20; i++) {
        studentWork.next({ studentWork: post(90 + i, 12) });
        tick(100);
      }
      expect(loads.length).toEqual(2);
      settle(loads[1], three);
      expect(component.failed()).toBeFalse();
      expect(component.network()).not.toBeNull();
      flush();
    }));
  });

  describe('a permission to see names withdrawn while the network is open', () => {
    const userIdColumns = /reply_user_ids|reply_workgroup_id|reply_post_id|\buser_id\b/;

    function open(): void {
      fixture.detectChanges();
      tick(0);
      settle(loads[0], three);
      permissions = { canViewStudentNames: true };
      configRetrieved.next({});
      fixture.detectChanges();
    }

    it('keeps the export menu open while names are added, and says the choice is made', fakeAsync(() => {
      open();
      const item = exportItem('.export-identity');
      expect(item.getAttribute('role')).toEqual('menuitemcheckbox');
      expect(item.getAttribute('aria-checked')).toEqual('false');
      item.click();
      fixture.detectChanges();
      expect(exporter().identifiedExport()).toBeTrue();
      const trigger: HTMLElement = fixture.nativeElement.querySelector('.export-menu');
      expect(trigger.getAttribute('aria-expanded')).toEqual('true');
      expect(exportItem('.export-identity').getAttribute('aria-checked')).toEqual('true');
      expect(exportItem('.identified-note')).not.toBeNull();
      const notes = exportItem<HTMLElement>('.menu-notes');
      expect(exportItem('.export-suite').getAttribute('aria-describedby')).toEqual(notes.id);
      flush();
    }));

    it('clears the identified choice when the configuration says so', fakeAsync(() => {
      open();
      expect(exportItem('.export-identity')).not.toBeNull();
      exporter().identifiedExport.set(true);
      permissions = { canViewStudentNames: false };
      configRetrieved.next({});
      fixture.detectChanges();
      expect(exporter().identifiedExport()).toBeFalse();
      expect(component.canViewStudentNames()).toBeFalse();
      expect(exportItem('.export-identity')).toBeNull();
      flush();
    }));

    it('closes an open tie dialog, whose names were fixed when it opened', fakeAsync(() => {
      open();
      component.openConversation(11, 10);
      tick(500);
      expect(document.querySelector('edge-conversation-dialog')).not.toBeNull();
      configRetrieved.next({});
      tick(500);
      expect(document.querySelector('edge-conversation-dialog')).not.toBeNull();
      permissions = { canViewStudentNames: false };
      configRetrieved.next({});
      tick(500);
      expect(document.querySelector('edge-conversation-dialog')).toBeNull();
      flush();
    }));

    it('builds a pseudonymous GEXF file once the permission is gone, even with no new configuration', fakeAsync(() => {
      open();
      exporter().identifiedExport.set(true);
      const date = new Date(2026, 10, 19);
      expect(exporter().gexfContent(false, date)).toContain('workgroupId');
      permissions = { canViewStudentNames: false };
      const xml = exporter().gexfContent(false, date);
      expect(xml).not.toContain('workgroupId');
      expect(exporter().identifiedExport()).toBeFalse();
      flush();
    }));

    it('builds a pseudonymous archive when the permission goes while the peer groups load', fakeAsync(() => {
      open();
      exporter().identifiedExport.set(true);
      const menu = exporter();
      const original = menu.suiteFiles.bind(menu);
      let built: any[];
      let identifiedArgument: boolean;
      spyOn(exporter(), 'suiteFiles').and.callFake((identified: boolean, ...rest: any[]) => {
        identifiedArgument = identified;
        built = original(identified, ...rest);
        throw new Error('stop before saving');
      });
      spyOn(console, 'error');
      exporter().exportSuite();
      permissions = { canViewStudentNames: false };
      configRetrieved.next({});
      peerGroupLoads[0].load.next(new Map([[10, 1]]));
      expect(identifiedArgument).toBeFalse();
      for (const file of built) {
        expect(file.content).not.toMatch(userIdColumns);
      }
      flush();
    }));
  });
});
