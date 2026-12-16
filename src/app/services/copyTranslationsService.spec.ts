import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { TeacherProjectService } from '../../assets/wise5/services/teacherProjectService';
import { StudentTeacherCommonServicesModule } from '../student-teacher-common-services.module';
import { ProjectLocale } from '../domain/projectLocale';
import { ComponentContent } from '../../assets/wise5/common/ComponentContent';
import { ConfigService } from '../../assets/wise5/services/configService';
import { CopyTranslationsService } from '../../assets/wise5/services/copyTranslationsService';
import { Node } from '../../assets/wise5/common/Node';

let configService: ConfigService;
let http: HttpTestingController;
let projectService: TeacherProjectService;
let service: CopyTranslationsService;
describe('CopyTranslationsService', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule, StudentTeacherCommonServicesModule],
      providers: [CopyTranslationsService, TeacherProjectService],
      teardown: { destroyAfterEach: false }
    });
    configService = TestBed.inject(ConfigService);
    http = TestBed.inject(HttpTestingController);
    projectService = TestBed.inject(TeacherProjectService);
    service = TestBed.inject(CopyTranslationsService);
  });
  tryCopyComponents();
});

function tryCopyComponents() {
  describe('tryCopyComponents()', () => {
    it('fetches all supported translations', () => {
      vi.spyOn(projectService, 'getLocale').mockReturnValue(
        new ProjectLocale({ default: 'en_us', supported: ['es', 'ja'] })
      );
      vi.spyOn(configService, 'getProjectId').mockReturnValue('123');
      vi.spyOn(configService, 'getConfigParam').mockReturnValue('/123/project.json');
      service.tryCopyComponents({ components: [{ id: 'abc' }] } as Node, [
        {
          id: 'abc',
          type: 'OpenResponse',
          prompt: 'hello',
          'prompt.i18n': { id: 'xyz' }
        } as ComponentContent
      ]);
      http.expectOne(`/123/translations.es.json`).flush({ xyz: {} });
      http.expectOne(`/123/translations.ja.json`).flush({ xyz: {} });
    });
  });
}
