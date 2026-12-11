import { ComponentFixture, TestBed } from '@angular/core/testing';
import { EditProjectLanguageSettingComponent } from './edit-project-language-setting.component';
import { TeacherProjectService } from '../../../services/teacherProjectService';
import { ProjectLocale } from '../../../../../app/domain/projectLocale';

class MockTeacherProjectService {
  getLocale() {}
  saveProject() {}
}
describe('EditProjectLanguageSettingComponent', () => {
  let component: EditProjectLanguageSettingComponent;
  let fixture: ComponentFixture<EditProjectLanguageSettingComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [EditProjectLanguageSettingComponent],
      providers: [{ provide: TeacherProjectService, useClass: MockTeacherProjectService }]
    });
    fixture = TestBed.createComponent(EditProjectLanguageSettingComponent);
    component = fixture.componentInstance;
    vi.spyOn(TestBed.inject(TeacherProjectService), 'getLocale').mockReturnValue(
      new ProjectLocale({ default: 'en_US', supported: [] })
    );
    fixture.detectChanges();
  });

  it('creates', () => {
    expect(component).toBeTruthy();
  });
});
