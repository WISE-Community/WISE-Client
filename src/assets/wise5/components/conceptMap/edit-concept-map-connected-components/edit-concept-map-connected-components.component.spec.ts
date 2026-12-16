import { provideHttpClient, withInterceptorsFromDi } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { StudentTeacherCommonServicesModule } from '../../../../../app/student-teacher-common-services.module';
import { ProjectService } from '../../../services/projectService';
import { ConceptMapContent } from '../ConceptMapContent';
import { EditConceptMapConnectedComponentsComponent } from './edit-concept-map-connected-components.component';

let component: EditConceptMapConnectedComponentsComponent;
let fixture: ComponentFixture<EditConceptMapConnectedComponentsComponent>;
const componentId1 = 'componentId1';
const nodeId1 = 'nodeId1';
describe('EditConceptMapConnectedComponentsComponent', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [EditConceptMapConnectedComponentsComponent, StudentTeacherCommonServicesModule],
      providers: [provideHttpClient(withInterceptorsFromDi())]
    }).compileComponents();
  });

  beforeEach(() => {
    fixture = TestBed.createComponent(EditConceptMapConnectedComponentsComponent);
    component = fixture.componentInstance;
    component.componentContent = {
      nodes: [],
      links: []
    };
    fixture.detectChanges();
  });

  askIfWantToCopyNodesAndLinks();
});

function createNode(id: string, label: string, fileName: string): any {
  return {
    id: id,
    label: label,
    fileName: fileName,
    height: 100,
    width: 100
  };
}

function createLink(id: string, label: string, color: string = 'blue'): any {
  return {
    id: id,
    label: label,
    color: color
  };
}

function askIfWantToCopyNodesAndLinks() {
  describe('askIfWantToCopyNodesAndLinks', () => {
    beforeEach(() => {
      vi.spyOn(TestBed.inject(ProjectService), 'getComponent').mockReturnValue({
        id: componentId1,
        nodes: [createNode('node1', 'Tree', 'tree.png')],
        links: [createLink('link1', 'Energy', 'green')]
      } as ConceptMapContent);
    });
    it('should copy nodes and links', () => {
      expectNumberOfNodesAndLinks(component.componentContent, 0, 0);
      vi.spyOn(window, 'confirm').mockReturnValue(true);
      component.askIfWantToCopyNodesAndLinks({ nodeId: nodeId1, componentId: componentId1 });
      expectNumberOfNodesAndLinks(component.componentContent, 1, 1);
    });
    it('should not copy nodes and links', () => {
      expectNumberOfNodesAndLinks(component.componentContent, 0, 0);
      vi.spyOn(window, 'confirm').mockReturnValue(false);
      component.askIfWantToCopyNodesAndLinks({ nodeId: nodeId1, componentId: componentId1 });
      expectNumberOfNodesAndLinks(component.componentContent, 0, 0);
    });
  });
}

function expectNumberOfNodesAndLinks(componentContent: any, numNodes: number, numLinks: number) {
  expect(componentContent.nodes.length).toEqual(numNodes);
  expect(componentContent.links.length).toEqual(numLinks);
}
