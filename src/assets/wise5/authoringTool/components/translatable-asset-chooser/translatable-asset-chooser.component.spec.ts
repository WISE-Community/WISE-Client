import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ConfigService } from '../../../services/configService';
import { TranslatableAssetChooserComponent } from './translatable-asset-chooser.component';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { BrowserAnimationsModule } from '@angular/platform-browser/animations';
import { StudentTeacherCommonServicesModule } from '../../../../../app/student-teacher-common-services.module';
import { MatDialogModule } from '@angular/material/dialog';
import { TeacherProjectService } from '../../../services/teacherProjectService';
import { ProjectLocale } from '../../../../../app/domain/projectLocale';
import { TeacherProjectTranslationService } from '../../../services/teacherProjectTranslationService';

describe('TranslatableAssetChooserComponent', () => {
  let component: TranslatableAssetChooserComponent;
  let fixture: ComponentFixture<TranslatableAssetChooserComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [
        BrowserAnimationsModule,
        HttpClientTestingModule,
        MatDialogModule,
        StudentTeacherCommonServicesModule,
        TranslatableAssetChooserComponent
      ],
      providers: [ConfigService, TeacherProjectService, TeacherProjectTranslationService]
    });
    vi.spyOn(TestBed.inject(TeacherProjectService), 'getLocale').mockReturnValue(
      new ProjectLocale({ default: 'en-US' })
    );
    vi.spyOn(TestBed.inject(TeacherProjectService), 'isDefaultLocale').mockReturnValue(true);
    fixture = TestBed.createComponent(TranslatableAssetChooserComponent);
    component = fixture.componentInstance;
    component.content = {};
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
