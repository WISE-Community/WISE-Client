import { ComponentFixture, TestBed } from '@angular/core/testing';
import { CRaterRubric } from '../CRaterRubric';
import { EditCRaterInfoComponent } from './edit-crater-info.component';
import { TeacherProjectService } from '../../../../services/teacherProjectService';

class MockTeacherProjectService {
  nodeChanged() {}
}

describe('EditCRaterInfoComponent', () => {
  let component: EditCRaterInfoComponent;
  let fixture: ComponentFixture<EditCRaterInfoComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [EditCRaterInfoComponent],
      providers: [{ provide: TeacherProjectService, useClass: MockTeacherProjectService }]
    }).compileComponents();
    vi.spyOn(TestBed.inject(TeacherProjectService), 'nodeChanged');

    fixture = TestBed.createComponent(EditCRaterInfoComponent);
    component = fixture.componentInstance;
    component.cRaterRubric = new CRaterRubric({ description: '', ideas: [] });
    fixture.detectChanges();
  });

  it('should have a description section and idea descriptions section', () => {
    expect(
      fixture.nativeElement.querySelectorAll('edit-crater-description').length
    ).toBeGreaterThan(0);
    expect(
      fixture.nativeElement.querySelectorAll('edit-crater-idea-descriptions').length
    ).toBeGreaterThan(0);
  });
});
