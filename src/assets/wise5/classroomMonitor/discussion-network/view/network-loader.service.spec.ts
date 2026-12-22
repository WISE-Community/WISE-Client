import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { BehaviorSubject, Observable, of, Subject } from 'rxjs';
import { filter } from 'rxjs/operators';
import { AnnotationService } from '../../../services/annotationService';
import { ConfigService } from '../../../services/configService';
import { TeacherWebSocketService } from '../../../services/teacherWebSocketService';
import {
  DiscussionNetworkDataService,
  DiscussionSnapshot
} from '../data/discussionNetworkData.service';
import { NetworkLoaderService } from './network-loader.service';

const snapshot: DiscussionSnapshot = {
  posts: [{ id: 1, workgroupId: 10, periodId: 1, studentData: { isSubmit: true } }],
  annotations: [],
  roster: [{ workgroupId: 10, periodId: 1, userIds: [5] }],
  students: [{ userId: 5, periodId: 1, workgroupId: 10 }]
};

describe('NetworkLoaderService', () => {
  let loads: number;
  let connection: BehaviorSubject<boolean>;
  let loader: NetworkLoaderService;

  beforeEach(() => {
    loads = 0;
    connection = new BehaviorSubject(true);
    TestBed.configureTestingModule({
      providers: [
        NetworkLoaderService,
        { provide: AnnotationService, useValue: { annotationSavedToServer$: new Subject() } },
        { provide: ConfigService, useValue: { configRetrieved$: new Subject() } },
        {
          // A cached or mocked source answers as soon as it is subscribed to.
          provide: DiscussionNetworkDataService,
          useValue: {
            loadSnapshot: (): Observable<DiscussionSnapshot> => {
              loads++;
              return of(snapshot);
            }
          }
        },
        {
          provide: TeacherWebSocketService,
          useValue: {
            newStudentWorkReceived$: new Subject(),
            newAnnotationReceived$: new Subject(),
            rxStomp: {
              connected$: connection.pipe(filter((connected) => connected)),
              connected: () => connection.value
            }
          }
        }
      ]
    });
    loader = TestBed.inject(NetworkLoaderService);
    loader.start({
      refs: signal([{ nodeId: 'node1', componentId: 'discussion' }]),
      discussions: signal([]),
      active: signal(true)
    });
    TestBed.tick();
  });

  it('loads again after a load that answered at once', () => {
    expect(loads).toEqual(1);
    expect(loader.installed().snapshot).toBe(snapshot);
    expect(loader.loading()).toBeFalse();
    loader.retry();
    expect(loads).toEqual(2);
    connection.next(false);
    connection.next(true);
    expect(loads).toEqual(3);
  });
});
