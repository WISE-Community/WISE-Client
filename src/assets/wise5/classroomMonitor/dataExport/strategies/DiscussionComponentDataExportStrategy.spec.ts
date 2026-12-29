import { DiscussionComponentDataExportStrategy } from './DiscussionComponentDataExportStrategy';
import { ExportStrategyTester } from './ExportStrategyTester';

const componentType: string = 'Discussion';
let exportStrategyTester: ExportStrategyTester;
let studentData1: any;
let studentData2: any;

describe('DiscussionComponentDataExportStrategy', () => {
  beforeEach(() => {
    exportStrategyTester = new ExportStrategyTester();
    exportStrategyTester.setUpServices();
    initializeStudentWork();
  });
  exportDiscussion();
  directReplyColumns();
  authorColumns();
});

function exportDiscussion(): void {
  describe('discussion export', () => {
    it('generates export with all student posts', () => {
      exportStrategyTester.setComponent({
        id: exportStrategyTester.componentId,
        type: componentType,
        prompt: exportStrategyTester.componentPrompt
      });
      exportStrategyTester.setStudentData([
        exportStrategyTester.createComponentState(
          componentType,
          exportStrategyTester.studentWorkId1,
          exportStrategyTester.studentWorkTimestampMilliseconds1,
          true,
          studentData1,
          exportStrategyTester.workgroupId1
        ),
        exportStrategyTester.createComponentState(
          componentType,
          exportStrategyTester.studentWorkId2,
          exportStrategyTester.studentWorkTimestampMilliseconds2,
          true,
          studentData2,
          exportStrategyTester.workgroupId2
        )
      ]);
      setUpExportStrategy();
      exportStrategyTester.componentExportStrategy.export();
      expect(exportStrategyTester.componentExportStrategy.generateCSVFile).toHaveBeenCalledWith(
        [
          exportStrategyTester.componentExportStrategy.defaultColumnNames,
          [
            1,
            exportStrategyTester.workgroupId1,
            exportStrategyTester.userId1,
            exportStrategyTester.studentName1,
            '',
            '',
            '',
            '',
            exportStrategyTester.periodName,
            exportStrategyTester.projectId,
            exportStrategyTester.projectTitle,
            exportStrategyTester.runId,
            exportStrategyTester.startDate,
            exportStrategyTester.endDate,
            exportStrategyTester.studentWorkTimestamp1,
            exportStrategyTester.studentWorkTimestamp1,
            exportStrategyTester.nodeId,
            exportStrategyTester.component.id,
            exportStrategyTester.componentPartNumber,
            exportStrategyTester.nodePositionAndTitle,
            exportStrategyTester.component.type,
            exportStrategyTester.component.prompt,
            studentData1,
            exportStrategyTester.studentWorkId1,
            exportStrategyTester.studentWorkId1,
            1,
            exportStrategyTester.studentWorkResponse1,
            '',
            '',
            '',
            String(exportStrategyTester.userId1),
            'Inferred from current roster'
          ],
          [
            2,
            exportStrategyTester.workgroupId2,
            exportStrategyTester.userId2,
            exportStrategyTester.studentName2,
            '',
            '',
            '',
            '',
            exportStrategyTester.periodName,
            exportStrategyTester.projectId,
            exportStrategyTester.projectTitle,
            exportStrategyTester.runId,
            exportStrategyTester.startDate,
            exportStrategyTester.endDate,
            exportStrategyTester.studentWorkTimestamp2,
            exportStrategyTester.studentWorkTimestamp2,
            exportStrategyTester.nodeId,
            exportStrategyTester.componentId,
            exportStrategyTester.componentPartNumber,
            exportStrategyTester.nodePositionAndTitle,
            exportStrategyTester.component.type,
            exportStrategyTester.component.prompt,
            studentData2,
            exportStrategyTester.studentWorkId1,
            exportStrategyTester.studentWorkId2,
            2,
            exportStrategyTester.studentWorkResponse2,
            exportStrategyTester.studentWorkId1,
            exportStrategyTester.workgroupId1,
            'Resolved',
            String(exportStrategyTester.userId2),
            'Inferred from current roster'
          ]
        ],
        exportStrategyTester.createExpectedFileName('discussion')
      );
    });

    it('exports a reply whose thread starts in a connected component', () => {
      exportStrategyTester.setComponent({
        id: exportStrategyTester.componentId,
        type: componentType,
        prompt: exportStrategyTester.componentPrompt
      });
      exportStrategyTester.setStudentData([
        exportStrategyTester.createComponentState(
          componentType,
          exportStrategyTester.studentWorkId2,
          exportStrategyTester.studentWorkTimestampMilliseconds2,
          true,
          studentData2,
          exportStrategyTester.workgroupId2
        )
      ]);
      setUpExportStrategy();
      exportStrategyTester.componentExportStrategy.export();
      expect(exportStrategyTester.componentExportStrategy.generateCSVFile).toHaveBeenCalledWith(
        [
          exportStrategyTester.componentExportStrategy.defaultColumnNames,
          [
            1,
            exportStrategyTester.workgroupId2,
            exportStrategyTester.userId2,
            exportStrategyTester.studentName2,
            '',
            '',
            '',
            '',
            exportStrategyTester.periodName,
            exportStrategyTester.projectId,
            exportStrategyTester.projectTitle,
            exportStrategyTester.runId,
            exportStrategyTester.startDate,
            exportStrategyTester.endDate,
            exportStrategyTester.studentWorkTimestamp2,
            exportStrategyTester.studentWorkTimestamp2,
            exportStrategyTester.nodeId,
            exportStrategyTester.componentId,
            exportStrategyTester.componentPartNumber,
            exportStrategyTester.nodePositionAndTitle,
            exportStrategyTester.component.type,
            exportStrategyTester.component.prompt,
            studentData2,
            exportStrategyTester.studentWorkId1,
            exportStrategyTester.studentWorkId2,
            2,
            exportStrategyTester.studentWorkResponse2,
            exportStrategyTester.studentWorkId1,
            '',
            'Target not found',
            String(exportStrategyTester.userId2),
            'Inferred from current roster'
          ]
        ],
        exportStrategyTester.createExpectedFileName('discussion')
      );
    });
  });
}

function directReplyColumns(): void {
  describe('direct reply columns', () => {
    const connectedComponentId = 'connected1';

    beforeEach(() => {
      exportStrategyTester.setComponent({
        id: exportStrategyTester.componentId,
        type: componentType,
        prompt: exportStrategyTester.componentPrompt,
        connectedComponents: [
          {
            nodeId: exportStrategyTester.nodeId,
            componentId: connectedComponentId,
            type: 'importWork'
          }
        ]
      });
    });

    it('also loads the connected components, only to resolve targets', () => {
      setUpExportStrategy();
      exportStrategyTester.componentExportStrategy.export();
      expect(exportStrategyTester.dataExportService.retrieveStudentData).toHaveBeenCalledWith(
        [
          { nodeId: exportStrategyTester.nodeId, componentId: exportStrategyTester.componentId },
          { nodeId: exportStrategyTester.nodeId, componentId: connectedComponentId }
        ],
        true,
        false,
        true
      );
    });

    it('names the post and workgroup being answered, the top-level post when none was recorded', () => {
      setStates([
        post(1, 101, {}),
        post(2, 102, { componentStateIdReplyingTo: 1 }),
        post(3, 103, { componentStateIdReplyingTo: 1, directReplyToComponentStateId: 2 })
      ]);
      const rows = exportRows();
      expect(directReplyOf(rows, 1)).toEqual(['', '', '']);
      expect(directReplyOf(rows, 2)).toEqual([1, 101, 'Resolved']);
      expect(directReplyOf(rows, 3)).toEqual([2, 102, 'Resolved']);
    });

    it('resolves a post imported from a connected component without exporting it', () => {
      setStates([
        { ...post(1, 101, {}), componentId: connectedComponentId },
        post(2, 102, { componentStateIdReplyingTo: 1, directReplyToComponentStateId: 1 })
      ]);
      const rows = exportRows();
      expect(rows.length).toEqual(1);
      expect(directReplyOf(rows, 2)).toEqual([1, 101, 'Resolved']);
    });

    it('keeps the ID of a target that cannot be found and attributes it to no workgroup', () => {
      setStates([
        post(1, 101, {}),
        post(2, 102, { componentStateIdReplyingTo: 1, directReplyToComponentStateId: 99 })
      ]);
      expect(directReplyOf(exportRows(), 2)).toEqual([99, '', 'Target not found']);
    });

    it('marks a target that is not an ID without writing the value', () => {
      setStates([
        post(1, 101, {}),
        post(2, 102, { componentStateIdReplyingTo: 1, directReplyToComponentStateId: {} })
      ]);
      expect(directReplyOf(exportRows(), 2)).toEqual(['', '', 'Invalid target']);
    });
  });
}

function post(id: number, workgroupId: number, studentData: any): any {
  return exportStrategyTester.createComponentState(
    componentType,
    id,
    exportStrategyTester.studentWorkTimestampMilliseconds1,
    true,
    { isSubmit: true, response: `post ${id}`, ...studentData },
    workgroupId
  );
}

function setStates(componentStates: any[]): void {
  exportStrategyTester.setStudentData(componentStates);
}

function exportRows(): any[][] {
  setUpExportStrategy();
  exportStrategyTester.componentExportStrategy.export();
  return (exportStrategyTester.componentExportStrategy.generateCSVFile as jasmine.Spy).calls
    .mostRecent()
    .args[0].slice(1);
}

function directReplyOf(rows: any[][], studentWorkId: number): any[] {
  const columns = exportStrategyTester.componentExportStrategy.defaultColumnNames;
  const row = rows.find((r) => r[columns.indexOf('Student Work ID')] === studentWorkId);
  return [
    row[columns.indexOf('Direct Reply To Student Work ID')],
    row[columns.indexOf('Direct Reply To Workgroup ID')],
    row[columns.indexOf('Direct Reply Status')]
  ];
}

function setUpExportStrategy(): void {
  exportStrategyTester.setUpExportStrategy(
    new DiscussionComponentDataExportStrategy(
      exportStrategyTester.nodeId,
      exportStrategyTester.component,
      exportStrategyTester.createComponentDataExportParams()
    )
  );
}

function initializeStudentWork(): void {
  studentData1 = { isSubmit: true, response: exportStrategyTester.studentWorkResponse1 };
  studentData2 = {
    isSubmit: true,
    componentStateIdReplyingTo: exportStrategyTester.studentWorkId1,
    response: exportStrategyTester.studentWorkResponse2
  };
}

function authorColumns(): void {
  describe('author columns', () => {
    beforeEach(() => {
      exportStrategyTester.setComponent({
        id: exportStrategyTester.componentId,
        type: componentType,
        prompt: exportStrategyTester.componentPrompt
      });
    });

    it('writes the recorded authors, which may differ from the current members', () => {
      setStates([post(1, exportStrategyTester.workgroupId1, { authorUserIds: [99, 98] })]);
      expect(authorsOf(exportRows(), 1)).toEqual(['98;99', 'Recorded (self-reported)']);
    });

    it('infers the only current member for a post without a record, and says so', () => {
      setStates([post(1, exportStrategyTester.workgroupId1, {})]);
      expect(authorsOf(exportRows(), 1)).toEqual([
        String(exportStrategyTester.userId1),
        'Inferred from current roster'
      ]);
    });

    it('marks a malformed record instead of inferring an author', () => {
      setStates([post(1, exportStrategyTester.workgroupId1, { authorUserIds: [] })]);
      expect(authorsOf(exportRows(), 1)).toEqual(['', 'Invalid record']);
    });

    it('labels a saved state that was never submitted instead of attributing it', () => {
      setStates([post(1, exportStrategyTester.workgroupId1, { isSubmit: undefined })]);
      expect(authorsOf(exportRows(), 1)).toEqual(['', 'Not submitted']);
    });

    it('leaves the author of a workgroup off the roster unknown', () => {
      setStates([post(1, 999, {})]);
      expect(authorsOf(exportRows(), 1)).toEqual(['', 'Unknown']);
    });
  });
}

function authorsOf(rows: any[][], studentWorkId: number): any[] {
  const columns = exportStrategyTester.componentExportStrategy.defaultColumnNames;
  const row = rows.find((r) => r[columns.indexOf('Student Work ID')] === studentWorkId);
  return [row[columns.indexOf('Author User IDs')], row[columns.indexOf('Author Source')]];
}
