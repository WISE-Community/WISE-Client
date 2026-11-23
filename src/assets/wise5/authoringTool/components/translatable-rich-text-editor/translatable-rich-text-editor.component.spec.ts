import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslatableRichTextEditorComponent } from './translatable-rich-text-editor.component';
import { ConfigService } from '../../../services/configService';
import { TeacherProjectTranslationService } from '../../../services/teacherProjectTranslationService';
import { TeacherProjectService } from '../../../services/teacherProjectService';
import { StudentTeacherCommonServicesModule } from '../../../../../app/student-teacher-common-services.module';
import { ProjectLocale } from '../../../../../app/domain/projectLocale';
import { provideHttpClient } from '@angular/common/http';

describe('TranslatableRichTextEditorComponent', () => {
  let component: TranslatableRichTextEditorComponent;
  let fixture: ComponentFixture<TranslatableRichTextEditorComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [StudentTeacherCommonServicesModule, TranslatableRichTextEditorComponent],
      providers: [
        ConfigService,
        provideHttpClient(),
        TeacherProjectTranslationService,
        TeacherProjectService
      ]
    });
    vi.spyOn(TestBed.inject(TeacherProjectService), 'getLocale').mockReturnValue(
      new ProjectLocale({ default: 'en-US' })
    );
    vi.spyOn(TestBed.inject(TeacherProjectService), 'isDefaultLocale').mockReturnValue(true);
    fixture = TestBed.createComponent(TranslatableRichTextEditorComponent);
    component = fixture.componentInstance;
    component.content = {};
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
