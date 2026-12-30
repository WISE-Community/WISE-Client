import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { StudentDataService } from '../../services/studentDataService';
import { WiseLinkComponent } from './wise-link.component';
import { provideHttpClient } from '@angular/common/http';
import { MockProviders } from 'ng-mocks';
import { ProjectService } from '../../services/projectService';

describe('WiseLinkComponent', () => {
  let component: WiseLinkComponent;
  let fixture: ComponentFixture<WiseLinkComponent>;
  const nodeId1 = 'node1';

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [WiseLinkComponent],
      providers: [MockProviders(MatDialog, ProjectService, StudentDataService), provideHttpClient()]
    }).compileComponents();
  });

  beforeEach(() => {
    fixture = TestBed.createComponent(WiseLinkComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should render a mat-raised-button when type is button', () => {
    component.type = 'button';
    component.linkText = 'Go to step';
    component.nodeId = nodeId1;
    fixture.detectChanges();
    const button = fixture.nativeElement.querySelector('button[mat-raised-button]');
    expect(button).toBeTruthy();
    expect(button.textContent.trim()).toBe('Go to step');
  });

  it('should go to step', () => {
    const closeAllSpy = spyOn(TestBed.inject(MatDialog), 'closeAll');
    const setCurrentNodeByNodeIdSpy = spyOn(
      TestBed.inject(StudentDataService),
      'setCurrentNodeByNodeId'
    );
    component.nodeId = nodeId1;
    component['goToStep']();
    expect(closeAllSpy).toHaveBeenCalled();
    expect(setCurrentNodeByNodeIdSpy).toHaveBeenCalledWith(nodeId1);
  });

  it('should dispatch wiselinkclicked event when communicator element exists', () => {
    const communicator = document.createElement('div');
    communicator.id = 'wise-link-communicator';
    document.body.appendChild(communicator);
    let receivedDetail: any = null;
    communicator.addEventListener('wiselinkclicked', (event: CustomEvent) => {
      receivedDetail = event.detail;
    });
    const closeAllSpy = spyOn(TestBed.inject(MatDialog), 'closeAll');
    component.nodeId = nodeId1;
    component.componentId = 'comp1';
    component['goToStep']();
    expect(closeAllSpy).toHaveBeenCalled();
    expect(receivedDetail).toEqual({ nodeId: nodeId1, componentId: 'comp1' });
    communicator.remove();
  });
});
