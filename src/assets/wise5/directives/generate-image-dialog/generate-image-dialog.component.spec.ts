import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialogRef, MAT_DIALOG_DATA } from '@angular/material/dialog';
import { StudentTeacherCommonServicesModule } from '../../../../app/student-teacher-common-services.module';
import { ComponentContent } from '../../common/ComponentContent';
import { ConceptMapService } from '../../components/conceptMap/conceptMapService';
import { DrawService } from '../../components/draw/drawService';
import { EmbeddedService } from '../../components/embedded/embeddedService';
import { GraphService } from '../../components/graph/graphService';
import { LabelService } from '../../components/label/labelService';
import { TableService } from '../../components/table/tableService';
import { ProjectService } from '../../services/projectService';
import { GenerateImageDialogComponent } from './generate-image-dialog.component';
import { provideHttpClient, withInterceptorsFromDi } from '@angular/common/http';

describe.skip('GenerateImageDialogComponent', () => {
  let component: GenerateImageDialogComponent;
  let fixture: ComponentFixture<GenerateImageDialogComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [GenerateImageDialogComponent, StudentTeacherCommonServicesModule],
      providers: [
        { provide: MAT_DIALOG_DATA, useValue: {} },
        { provide: MatDialogRef, useValue: { close() {} } },
        provideHttpClient(withInterceptorsFromDi()),
        provideHttpClientTesting()
      ]
    }).compileComponents();
  });

  beforeEach(() => {
    fixture = TestBed.createComponent(GenerateImageDialogComponent);
    vi.spyOn(TestBed.inject(ProjectService), 'getComponent').mockReturnValue(
      {} as ComponentContent
    );
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should get component service', () => {
    expect(component.getComponentService('ConceptMap')).toEqual(TestBed.inject(ConceptMapService));
    expect(component.getComponentService('Draw')).toEqual(TestBed.inject(DrawService));
    expect(component.getComponentService('Embedded')).toEqual(TestBed.inject(EmbeddedService));
    expect(component.getComponentService('Graph')).toEqual(TestBed.inject(GraphService));
    expect(component.getComponentService('Label')).toEqual(TestBed.inject(LabelService));
    expect(component.getComponentService('Table')).toEqual(TestBed.inject(TableService));
  });

  it('should call generateImageFromRenderedComponentState', () => {
    component.componentState = { componentType: 'Draw' };
    const generateImageSpy = vi
      .spyOn(TestBed.inject(DrawService), 'generateImageFromRenderedComponentState')
      .mockReturnValue(Promise.resolve({}));
    component.generateImage();
    expect(generateImageSpy).toHaveBeenCalled();
  });
});
