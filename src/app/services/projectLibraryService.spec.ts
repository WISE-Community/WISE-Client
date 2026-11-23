import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ConfigService } from '../../assets/wise5/services/configService';
import { ProjectLibraryService } from '../../assets/wise5/services/projectLibraryService';
import { provideHttpClient, withInterceptorsFromDi } from '@angular/common/http';

let configService: ConfigService;
let http: HttpTestingController;
let service: ProjectLibraryService;

describe('ProjectLibraryService', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [],
      providers: [
        ProjectLibraryService,
        ConfigService,
        provideHttpClient(withInterceptorsFromDi()),
        provideHttpClientTesting()
      ]
    });
    http = TestBed.inject(HttpTestingController);
    service = TestBed.inject(ProjectLibraryService);
    configService = TestBed.inject(ConfigService);
  });
  getLibraryProjects();
});

function getLibraryProjects() {
  describe('getLibraryProjects()', () => {
    const getLibraryProjectsURL = '/api/project/library';
    const unit1 = { id: 1, name: 'one' };
    const unit2 = { id: 2, name: 'two' };
    const unit3 = { id: 3, name: 'three' };
    const libraryProjects = [
      {
        children: [unit3, unit1]
      },
      {
        children: [unit2, unit1]
      }
    ];
    beforeEach(() => {
      vi.spyOn(configService, 'getConfigParam').mockImplementation(() => {
        return getLibraryProjectsURL;
      });
    });
    it('gets the library projects, sorted and filtered', () => {
      service.getLibraryProjects().subscribe((projects) => {
        expect(projects).toEqual([unit3, unit2, unit1]);
      });
      http.expectOne(getLibraryProjectsURL).flush(libraryProjects);
    });
  });
}
