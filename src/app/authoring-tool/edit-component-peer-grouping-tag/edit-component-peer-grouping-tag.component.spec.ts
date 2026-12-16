import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MockComponent, MockProviders } from 'ng-mocks';
import { SelectPeerGroupingAuthoringComponent } from '../../../assets/wise5/authoringTool/peer-grouping/select-peer-grouping-authoring/select-peer-grouping-authoring.component';
import { PeerGroupingAuthoringService } from '../../../assets/wise5/services/peerGroupingAuthoringService';
import { TeacherProjectService } from '../../../assets/wise5/services/teacherProjectService';
import { PeerGrouping } from '../../domain/peerGrouping';
import { EditComponentPeerGroupingTagComponent } from './edit-component-peer-grouping-tag.component';

let component: EditComponentPeerGroupingTagComponent;
let fixture: ComponentFixture<EditComponentPeerGroupingTagComponent>;
let projectService: TeacherProjectService;
const tag1: string = 'tag1';
const tag2: string = 'tag2';
describe('EditComponentPeerGroupingTagComponent', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        EditComponentPeerGroupingTagComponent,
        MockComponent(SelectPeerGroupingAuthoringComponent)
      ],
      providers: [MockProviders(PeerGroupingAuthoringService, TeacherProjectService)]
    }).compileComponents();
  });

  beforeEach(() => {
    fixture = TestBed.createComponent(EditComponentPeerGroupingTagComponent);
    component = fixture.componentInstance;
    component.componentContent = { peerGroupingTag: tag1 };
    projectService = TestBed.inject(TeacherProjectService);
    vi.spyOn(projectService, 'getPeerGroupings').mockReturnValue([]);
    const peerGrouping1 = new PeerGrouping({ tag: tag1 });
    vi.spyOn(TestBed.inject(PeerGroupingAuthoringService), 'getPeerGrouping').mockReturnValue(
      peerGrouping1
    );
    fixture.detectChanges();
  });

  peerGroupingTagChanged();
});

function peerGroupingTagChanged() {
  it('should handle peer grouping tag changed', () => {
    const componentChangedSpy = vi.spyOn(projectService, 'componentChanged');
    expect(component.componentContent.peerGroupingTag).toEqual(tag1);
    component.peerGroupingTagChanged(tag2);
    expect(component.componentContent.peerGroupingTag).toEqual(tag2);
    expect(componentChangedSpy).toHaveBeenCalled();
  });
}
