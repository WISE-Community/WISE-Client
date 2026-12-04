import { Component, forwardRef } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { AnnotationService } from '../../../services/annotationService';
import { ConfigService } from '../../../services/configService';
import { NodeService } from '../../../services/nodeService';
import { NotebookService } from '../../../services/notebookService';
import { ProjectService } from '../../../services/projectService';
import { StudentAssetService } from '../../../services/studentAssetService';
import { StudentDataService } from '../../../services/studentDataService';
import { ComponentStudent } from '../../component-student.component';
import { ComponentService } from '../../componentService';
import { ComponentHeaderComponent } from '../../../directives/component-header/component-header.component';
import { MatCard, MatCardContent } from '@angular/material/card';
import { ShowWorkStudentComponent } from '../../showWork/show-work-student/show-work-student.component';

@Component({
  imports: [
    ComponentHeaderComponent,
    MatCard,
    MatCardContent,
    forwardRef(() => ShowWorkStudentComponent)
  ],
  styleUrl: './show-my-work-student.component.scss',
  templateUrl: './show-my-work-student.component.html'
})
export class ShowMyWorkStudentComponent extends ComponentStudent {
  showWorkComponentContent: any;
  showWorkComponentId: string;
  showWorkNodeId: string;
  studentWork: any;

  constructor(
    protected annotationService: AnnotationService,
    protected componentService: ComponentService,
    protected configService: ConfigService,
    protected dialog: MatDialog,
    protected nodeService: NodeService,
    protected notebookService: NotebookService,
    protected projectService: ProjectService,
    protected studentAssetService: StudentAssetService,
    protected studentDataService: StudentDataService
  ) {
    super(
      annotationService,
      componentService,
      configService,
      dialog,
      nodeService,
      notebookService,
      studentAssetService,
      studentDataService
    );
  }

  ngOnInit(): void {
    super.ngOnInit();
    this.showWorkComponentContent = this.projectService.getComponent(
      this.componentContent.showWorkNodeId,
      this.componentContent.showWorkComponentId
    );
    this.showWorkComponentContent = this.projectService.injectAssetPaths(
      this.showWorkComponentContent
    );
    this.showWorkComponentId = this.componentContent.showWorkComponentId;
    this.showWorkNodeId = this.componentContent.showWorkNodeId;
    this.studentWork = this.studentDataService.getLatestComponentStateByNodeIdAndComponentId(
      this.componentContent.showWorkNodeId,
      this.componentContent.showWorkComponentId
    );
  }
}
