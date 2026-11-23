import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ConfigService } from '../../../services/configService';
import { TranslatableTextareaComponent } from './translatable-textarea.component';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { BrowserAnimationsModule } from '@angular/platform-browser/animations';
import { StudentTeacherCommonServicesModule } from '../../../../../app/student-teacher-common-services.module';
import { TeacherProjectService } from '../../../services/teacherProjectService';
import { ProjectLocale } from '../../../../../app/domain/projectLocale';
import { TeacherProjectTranslationService } from '../../../services/teacherProjectTranslationService';

describe('TranslatableTextareaComponent', () => {
  let component: TranslatableTextareaComponent;
  let fixture: ComponentFixture<TranslatableTextareaComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [
        BrowserAnimationsModule,
        HttpClientTestingModule,
        StudentTeacherCommonServicesModule,
        TranslatableTextareaComponent
      ],
      providers: [ConfigService, TeacherProjectTranslationService, TeacherProjectService]
    });
    vi.spyOn(TestBed.inject(TeacherProjectService), 'getLocale').mockReturnValue(
      new ProjectLocale({ default: 'en-US' })
    );
    vi.spyOn(TestBed.inject(TeacherProjectService), 'isDefaultLocale').mockReturnValue(true);
    fixture = TestBed.createComponent(TranslatableTextareaComponent);
    component = fixture.componentInstance;
    component.content = {};
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
