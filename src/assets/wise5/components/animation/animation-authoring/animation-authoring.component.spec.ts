import { provideHttpClient, withInterceptorsFromDi } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ProjectLocale } from '../../../../../app/domain/projectLocale';
import { ProjectAssetService } from '../../../../../app/services/projectAssetService';
import { StudentTeacherCommonServicesModule } from '../../../../../app/student-teacher-common-services.module';
import { copy } from '../../../common/object/object';
import { TeacherNodeService } from '../../../services/teacherNodeService';
import { TeacherProjectService } from '../../../services/teacherProjectService';
import { TeacherProjectTranslationService } from '../../../services/teacherProjectTranslationService';
import { MockNodeService } from '../../common/MockNodeService';
import { AnimationAuthoring } from './animation-authoring.component';

let component: AnimationAuthoring;
let fixture: ComponentFixture<AnimationAuthoring>;
describe('AnimationAuthoring', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [AnimationAuthoring, StudentTeacherCommonServicesModule],
      providers: [
        { provide: TeacherNodeService, useClass: MockNodeService },
        ProjectAssetService,
        TeacherProjectService,
        TeacherProjectTranslationService,
        provideHttpClient(withInterceptorsFromDi())
      ]
    });
    const projectService = TestBed.inject(TeacherProjectService);
    vi.spyOn(projectService, 'getLocale').mockReturnValue(new ProjectLocale({ default: 'en-US' }));
    fixture = TestBed.createComponent(AnimationAuthoring);
    component = fixture.componentInstance;
    const componentContent = createComponentContent();
    vi.spyOn(projectService, 'isDefaultLocale').mockReturnValue(true);
    vi.spyOn(projectService, 'getComponent').mockReturnValue(copy(componentContent));
    vi.spyOn(component, 'componentChanged');
    component.componentContent = copy(componentContent);
    fixture.detectChanges();
  });

  shouldAddAnAnimationObject();
  shouldAddADataPointToAnAnimationObject();
  shouldAddADataSourceFromAnAnimationObject();
  shouldDeleteADataSourceFromAnAnimationObject();
});

function createComponentContent() {
  return {
    id: '3tyam4h4iy',
    type: 'Animation',
    prompt: '',
    showSaveButton: false,
    showSubmitButton: false,
    widthInPixels: 600,
    widthInUnits: 60,
    heightInPixels: 200,
    heightInUnits: 20,
    dataXOriginInPixels: 0,
    dataYOriginInPixels: 80,
    coordinateSystem: 'screen',
    objects: [],
    showAddToNotebookButton: true
  };
}

function shouldAddAnAnimationObject() {
  it('should add an animation object', () => {
    component.addObject();
    expect(component.componentContent.objects.length).toEqual(1);
  });
}

function shouldAddADataPointToAnAnimationObject() {
  it('should add a data point to an animation object', () => {
    const animationObject: any = {};
    component.addDataPointToObject(animationObject);
    expect(animationObject.data.length).toEqual(1);
  });
}

function shouldAddADataSourceFromAnAnimationObject() {
  it('should add a data source from an animation object', () => {
    const animationObject: any = {};
    component.addDataSource(animationObject);
    expect(animationObject.dataSource).not.toBeNull();
  });
}

function shouldDeleteADataSourceFromAnAnimationObject() {
  it('should delete a data source from an animation object', () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const animationObject = {
      dataSource: {}
    };
    component.deleteDataSource(animationObject);
    expect(animationObject.hasOwnProperty('dataSource')).toBeFalsy();
  });
}
