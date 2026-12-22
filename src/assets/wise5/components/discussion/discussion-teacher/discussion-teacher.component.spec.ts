import { provideHttpClient, withInterceptorsFromDi } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { MockComponents } from 'ng-mocks';
import { StudentTeacherCommonServicesModule } from '../../../../../app/student-teacher-common-services.module';
import { Component } from '../../../common/Component';
import { ComponentContent } from '../../../common/ComponentContent';
import { ComponentAnnotationsComponent } from '../../../directives/componentAnnotations/component-annotations.component';
import { ComponentHeaderComponent } from '../../../directives/component-header/component-header.component';
import { AnnotationService } from '../../../services/annotationService';
import { ConfigService } from '../../../services/configService';
import { ProjectService } from '../../../services/projectService';
import { TeacherDataService } from '../../../services/teacherDataService';
import { ClassResponseTeacherComponent } from '../class-response-teacher/class-response-teacher.component';
import { TeacherDiscussionService } from '../teacherDiscussionService';
import { DiscussionTeacherComponent } from './discussion-teacher.component';

describe('DiscussionTeacherComponent', () => {
  let component: DiscussionTeacherComponent;
  let createFlag: jasmine.Spy;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [
        DiscussionTeacherComponent,
        StudentTeacherCommonServicesModule,
        MockComponents(
          ClassResponseTeacherComponent,
          ComponentAnnotationsComponent,
          ComponentHeaderComponent
        )
      ],
      providers: [
        provideHttpClient(withInterceptorsFromDi()),
        provideHttpClientTesting(),
        TeacherDiscussionService,
        {
          provide: TeacherDataService,
          useValue: {
            getComponentStatesByWorkgroupId: () => [],
            getComponentStatesByComponentId: () => []
          }
        }
      ]
    });
    const fixture = TestBed.createComponent(DiscussionTeacherComponent);
    spyOn(TestBed.inject(ProjectService), 'isSpaceExists').and.returnValue(false);
    const configService = TestBed.inject(ConfigService);
    spyOn(configService, 'getUserInfoByWorkgroupId').and.returnValue({ periodId: 5 } as any);
    spyOn(configService, 'getMyUserInfo').and.returnValue({ workgroupId: 1 } as any);
    spyOn(configService, 'getRunId').and.returnValue(100);
    const annotationService = TestBed.inject(AnnotationService);
    createFlag = spyOn(annotationService, 'createInappropriateFlagAnnotation').and.returnValue(
      {} as any
    );
    spyOn(annotationService, 'saveAnnotation').and.returnValue(Promise.resolve({} as any));
    component = fixture.componentInstance;
    component.component = new Component({ id: 'c1', type: 'Discussion' } as ComponentContent, 'n1');
    spyOn(component, 'subscribeToSubscriptions').and.callFake(() => {});
    spyOn(component, 'broadcastDoneRenderingComponent').and.callFake(() => {});
    spyOn(component, 'isNotebookEnabled').and.returnValue(false);
    spyOn(component, 'registerNotebookItemChosenListener').and.callFake(() => {});
    component.periodId = 5;
    fixture.detectChanges();
  });

  async function hide(componentState: any): Promise<void> {
    (component as any).hidePost(componentState);
    await TestBed.inject(AnnotationService).saveAnnotation(null);
  }

  it('flags a post under the component it was written in', async () => {
    await hide({ id: 4, workgroupId: 40, nodeId: 'n0', componentId: 'c0' });
    expect(createFlag.calls.mostRecent().args.slice(2, 4)).toEqual(['n0', 'c0']);
  });

  it('flags a post written in this component under this component', async () => {
    await hide({ id: 1, workgroupId: 10, nodeId: 'n1', componentId: 'c1' });
    expect(createFlag.calls.mostRecent().args.slice(2, 4)).toEqual(['n1', 'c1']);
  });

  it('re-renders when a post in a connected component is flagged', () => {
    component.componentContent.connectedComponents = [
      { nodeId: 'n0', componentId: 'c0', type: 'importWork' }
    ];
    const renderDiscussionSpy = spyOn(component as any, 'renderDiscussion');
    TestBed.inject(AnnotationService).broadcastAnnotationReceived({
      nodeId: 'n0',
      componentId: 'c0',
      type: 'inappropriateFlag'
    } as any);
    expect(renderDiscussionSpy).toHaveBeenCalled();
  });
});
