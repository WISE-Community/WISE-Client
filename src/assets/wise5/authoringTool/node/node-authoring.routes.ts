import { inject } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { CanDeactivateFn, Routes } from '@angular/router';
import { NodeAdvancedAuthoringComponent } from './advanced/node-advanced-authoring/node-advanced-authoring.component';
import { NodeAuthoringParentComponent } from './node-authoring-parent/node-authoring-parent.component';
import { NodeAuthoringComponent } from './node-authoring/node-authoring.component';

const canDeactivateStepJsonEditor: CanDeactivateFn<NodeAuthoringComponent> = () => {
  const advancedDialog = inject(MatDialog).openDialogs.find(
    (dialogRef) => dialogRef.componentInstance instanceof NodeAdvancedAuthoringComponent
  );
  return advancedDialog?.componentInstance.canDeactivate() ?? true;
};

export const routes: Routes = [
  {
    path: '',
    component: NodeAuthoringParentComponent,
    children: [
      {
        path: '',
        component: NodeAuthoringComponent,
        canDeactivate: [canDeactivateStepJsonEditor]
      },
      {
        path: 'import-component',
        loadChildren: () =>
          import('../importComponent/import-component.routes').then((m) => m.routes)
      }
    ]
  }
];
