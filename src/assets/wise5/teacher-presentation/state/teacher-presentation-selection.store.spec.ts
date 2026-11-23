import type { MockedObject } from 'vitest';
import { fakeAsync, TestBed, tick } from '@angular/core/testing';
import { of } from 'rxjs';
import { TeacherPresentationSelectionStore } from './teacher-presentation-selection.store';
import { TeacherPresentationConfigService } from '../services/teacher-presentation-config.service';
import {
  DiscussionPresentationItem,
  IdeasPresentationItem,
  IdeasPresentationResponse,
  TeacherPresentationConfig
} from '../models/teacher-presentation-config';

describe('TeacherPresentationSelectionStore', () => {
  let store: TeacherPresentationSelectionStore;
  let configServiceSpy: Pick<
    MockedObject<TeacherPresentationConfigService>,
    'getConfig' | 'saveConfig'
  >;

  beforeEach(() => {
    configServiceSpy = {
      getConfig: vi.fn().mockName('TeacherPresentationConfigService.getConfig'),
      saveConfig: vi.fn().mockName('TeacherPresentationConfigService.saveConfig')
    };
    configServiceSpy.getConfig.mockReturnValue(of(null));
    configServiceSpy.saveConfig.mockReturnValue(of({} as TeacherPresentationConfig));

    TestBed.configureTestingModule({
      providers: [
        TeacherPresentationSelectionStore,
        { provide: TeacherPresentationConfigService, useValue: configServiceSpy }
      ]
    });

    store = TestBed.inject(TeacherPresentationSelectionStore);
  });

  it('should initialize with default values', () => {
    expect(store.selectedCount()).toBe(0);
    expect(store.hasSelections()).toBe(false);
    expect(store.studentNamesDisplay()).toBe('hide');
    expect(store.showComponentPrompt()).toBe(true);
    expect(store.prompt()).toBeNull();
  });

  describe('Discussion Selection operations', () => {
    it('should select and deselect items', () => {
      store.select(100);
      expect(store.isSelected(100)).toBe(true);
      expect(store.selectedCount()).toBe(1);
      expect(store.hasSelections()).toBe(true);

      store.deselect(100);
      expect(store.isSelected(100)).toBe(false);
      expect(store.selectedCount()).toBe(0);
      expect(store.hasSelections()).toBe(false);
    });

    it('should toggle item selection state', () => {
      store.toggle(100);
      expect(store.isSelected(100)).toBe(true);

      store.toggle(100);
      expect(store.isSelected(100)).toBe(false);
    });

    it('should select and deselect multiple items', () => {
      store.selectMultiple([100, 101, 102]);
      expect(store.isSelected(100)).toBe(true);
      expect(store.isSelected(101)).toBe(true);
      expect(store.isSelected(102)).toBe(true);
      expect(store.selectedCount()).toBe(3);

      store.deselectMultiple([100, 102]);
      expect(store.isSelected(100)).toBe(false);
      expect(store.isSelected(101)).toBe(true);
      expect(store.isSelected(102)).toBe(false);
      expect(store.selectedCount()).toBe(1);
    });

    it('should set and clear selections', () => {
      store.setSelections([200, 201]);
      expect(store.selectedCount()).toBe(2);
      expect(store.isSelected(200)).toBe(true);
      expect(store.isSelected(201)).toBe(true);

      store.clearSelections();
      expect(store.selectedCount()).toBe(0);
      expect(store.hasSelections()).toBe(false);
    });
  });

  describe('Discussion Config persistence', () => {
    beforeEach(() => {
      configServiceSpy.getConfig.mockReturnValue(of(null));
      configServiceSpy.saveConfig.mockReturnValue(of({} as TeacherPresentationConfig));
      store.init(1, 10, 'node1', 'comp1', 'Discussion', 'Discussion');
    });

    it('should populate store state when existing config is loaded on init', () => {
      const mockConfig: TeacherPresentationConfig = {
        id: 1,
        runId: 1,
        periodId: 10,
        nodeId: 'node1',
        componentId: 'comp1',
        componentType: 'Discussion',
        type: 'Discussion',
        items: [{ studentWorkId: 101 }, { studentWorkId: 102 }],
        studentNamesDisplay: 'anonymize',
        showComponentPrompt: false,
        prompt: 'Initial prompt'
      };
      configServiceSpy.getConfig.mockReturnValue(of(mockConfig));

      store.init(1, 10, 'node1', 'comp1', 'Discussion', 'Discussion');

      expect(store.selectedCount()).toBe(2);
      expect(store.isSelected(101)).toBe(true);
      expect(store.isSelected(102)).toBe(true);
      expect(store.studentNamesDisplay()).toBe('anonymize');
      expect(store.showComponentPrompt()).toBe(false);
      expect(store.prompt()).toBe('Initial prompt');
    });

    it('should default showComponentPrompt to true when config omits it', () => {
      const mockConfig: TeacherPresentationConfig = {
        id: 1,
        runId: 1,
        periodId: 10,
        nodeId: 'node1',
        componentId: 'comp1',
        componentType: 'Discussion',
        type: 'Discussion',
        items: [],
        studentNamesDisplay: 'hide',
        showComponentPrompt: undefined as any,
        prompt: null
      };
      configServiceSpy.getConfig.mockReturnValue(of(mockConfig));

      store.init(1, 10, 'node1', 'comp1', 'Discussion', 'Discussion');

      expect(store.showComponentPrompt()).toBe(true);
    });

    it('should preserve empty string prompt when config has empty prompt', () => {
      const mockConfig: TeacherPresentationConfig = {
        id: 1,
        runId: 1,
        periodId: 10,
        nodeId: 'node1',
        componentId: 'comp1',
        componentType: 'Discussion',
        items: [],
        studentNamesDisplay: 'hide',
        showComponentPrompt: true,
        type: 'Discussion',
        prompt: ''
      };
      configServiceSpy.getConfig.mockReturnValue(of(mockConfig));

      store.init(1, 10, 'node1', 'comp1', 'Discussion', 'Discussion');

      expect(store.prompt()).toBe('');
    });

    it('should debounce autosave by 1 second when selecting items', fakeAsync(() => {
      store.select(100);
      expect(configServiceSpy.saveConfig).not.toHaveBeenCalled();

      tick(500);
      expect(configServiceSpy.saveConfig).not.toHaveBeenCalled();

      tick(500);
      expect(configServiceSpy.saveConfig).toHaveBeenCalledTimes(1);
      const payload = vi.mocked(configServiceSpy.saveConfig).mock.lastCall[0];
      expect(payload.runId).toBe(1);
      expect(payload.periodId).toBe(10);
      expect(payload.type).toBe('Discussion');
      expect(payload.items?.length).toBe(1);
      expect((payload.items?.[0] as DiscussionPresentationItem).studentWorkId).toBe(100);
      expect(payload.showComponentPrompt).toBe(true);
    }));

    it('should debounce autosave by 1 second when setShowComponentPrompt is called', fakeAsync(() => {
      store.setShowComponentPrompt(false);
      expect(store.showComponentPrompt()).toBe(false);

      tick(1000);
      expect(configServiceSpy.saveConfig).toHaveBeenCalledTimes(1);
      const payload = vi.mocked(configServiceSpy.saveConfig).mock.lastCall[0];
      expect(payload.showComponentPrompt).toBe(false);
    }));

    it('setPrompt should save immediately without waiting for debounce', () => {
      store.setPrompt('Custom teacher prompt');
      expect(configServiceSpy.saveConfig).toHaveBeenCalledTimes(1);
      const payload = vi.mocked(configServiceSpy.saveConfig).mock.lastCall[0];
      expect(payload.prompt).toBe('Custom teacher prompt');
    });
  });

  describe('Ideas Selection operations', () => {
    const response = (
      studentWorkId: number,
      responseTimestamp: number | null = null,
      workgroupId = 1,
      text = `text ${studentWorkId}`
    ): IdeasPresentationResponse => ({ studentWorkId, workgroupId, responseTimestamp, text });
    // Two messages from the same chat: later saves keep the same timestamps.
    const message1 = response(501, 1000);
    const message2 = response(501, 2000);

    beforeEach(() => {
      configServiceSpy.getConfig.mockReturnValue(of(null));
      configServiceSpy.saveConfig.mockReturnValue(of({} as TeacherPresentationConfig));
      store.init(1, 10, 'node1', 'comp1', 'OpenResponse', 'Ideas');
    });

    it('should toggle idea category selection', () => {
      expect(store.isIdeaSelected('idea_1')).toBe(false);
      expect(store.hasSelections()).toBe(false);

      store.toggleIdea('idea_1');
      expect(store.isIdeaSelected('idea_1')).toBe(true);
      expect(store.hasSelections()).toBe(true);

      store.toggleIdea('idea_1');
      expect(store.isIdeaSelected('idea_1')).toBe(false);
      expect(store.hasSelections()).toBe(false);
    });

    it('should automatically select idea category when a response is selected', () => {
      expect(store.isIdeaSelected('idea_1')).toBe(false);
      expect(store.isIdeaResponseSelected('idea_1', message1)).toBe(false);

      store.toggleIdeaResponse('idea_1', message1);
      expect(store.isIdeaSelected('idea_1')).toBe(true);
      expect(store.isIdeaResponseSelected('idea_1', message1)).toBe(true);
    });

    it('should select messages from the same student work independently', () => {
      store.toggleIdeaResponse('idea_1', message1);
      expect(store.isIdeaResponseSelected('idea_1', message1)).toBe(true);
      expect(store.isIdeaResponseSelected('idea_1', message2)).toBe(false);

      store.toggleIdeaResponse('idea_1', message2);
      expect(store.isIdeaResponseSelected('idea_1', message2)).toBe(true);
    });

    it('should identify a chat message by workgroup and timestamp, not by student work id', () => {
      store.toggleIdeaResponse('idea_1', message1);
      // The same message seen in a later save of the chat has a different studentWorkId
      expect(store.isIdeaResponseSelected('idea_1', { ...message1, studentWorkId: 999 })).toBe(
        true
      );
    });

    it('should retain response as standalone when idea category is unchecked', () => {
      store.toggleIdeaResponse('idea_1', message1);
      expect(store.isIdeaSelected('idea_1')).toBe(true);

      // Uncheck idea category
      store.toggleIdea('idea_1');
      expect(store.isIdeaSelected('idea_1')).toBe(false);
      // Response remains selected
      expect(store.isIdeaResponseSelected('idea_1', message1)).toBe(true);
      expect(store.hasSelections()).toBe(true);
    });

    it('should keep idea category checked when unchecking a response', () => {
      store.toggleIdea('idea_1');
      store.toggleIdeaResponse('idea_1', message1);
      expect(store.isIdeaSelected('idea_1')).toBe(true);
      expect(store.isIdeaResponseSelected('idea_1', message1)).toBe(true);

      // Uncheck response
      store.toggleIdeaResponse('idea_1', message1);
      expect(store.isIdeaResponseSelected('idea_1', message1)).toBe(false);
      // Idea category remains selected
      expect(store.isIdeaSelected('idea_1')).toBe(true);
      expect(store.hasSelections()).toBe(true);
    });

    it('should debounce autosave by 1 second with Ideas payload structure', fakeAsync(() => {
      store.toggleIdea('idea_1');
      store.toggleIdeaResponse('idea_1', message1);
      store.toggleIdeaResponse('idea_1', message2);

      tick(1000);
      expect(configServiceSpy.saveConfig).toHaveBeenCalledTimes(1);
      const payload = vi.mocked(configServiceSpy.saveConfig).mock.lastCall[0];
      expect(payload.type).toBe('Ideas');
      expect(payload.items?.length).toBe(1);

      const ideaItem = payload.items?.[0] as IdeasPresentationItem;
      expect(ideaItem.ideaId).toBe('idea_1');
      expect(ideaItem.responses).toEqual([message1, message2]);
      expect(payload.showComponentPrompt).toBe(true);
    }));

    it('should save standalone responses with ideaId: null when idea category is unchecked', fakeAsync(() => {
      store.toggleIdeaResponse('idea_1', message1);
      // Uncheck the category
      store.toggleIdea('idea_1');

      tick(1000);
      expect(configServiceSpy.saveConfig).toHaveBeenCalled();
      const payload = vi.mocked(configServiceSpy.saveConfig).mock.lastCall[0];
      expect(payload.type).toBe('Ideas');
      expect(payload.items?.length).toBe(1);

      const standaloneItem = payload.items?.[0] as IdeasPresentationItem;
      expect(standaloneItem.ideaId).toBeNull();
      expect(standaloneItem.responses).toEqual([message1]);
    }));

    it('should restore child responses and remove from standalone when re-selecting idea category', fakeAsync(() => {
      // 1. Select response (auto-selects idea category)
      store.toggleIdeaResponse('idea_1', message1);
      tick(1000);
      let payload = vi.mocked(configServiceSpy.saveConfig).mock.lastCall[0];
      expect(payload.items).toEqual([{ ideaId: 'idea_1', responses: [message1] }]);

      // 2. Unselect idea category (response becomes standalone)
      store.toggleIdea('idea_1');
      tick(1000);
      payload = vi.mocked(configServiceSpy.saveConfig).mock.lastCall[0];
      expect(payload.items).toEqual([{ ideaId: null, responses: [message1] }]);

      // 3. Re-select idea category (response moves back under idea_1, standalone is cleared)
      store.toggleIdea('idea_1', [message1]);
      tick(1000);
      payload = vi.mocked(configServiceSpy.saveConfig).mock.lastCall[0];
      expect(payload.items).toEqual([{ ideaId: 'idea_1', responses: [message1] }]);
    }));

    it('should load existing Ideas config into state on init', () => {
      const mockIdeasConfig: TeacherPresentationConfig = {
        id: 2,
        runId: 1,
        periodId: 10,
        nodeId: 'node1',
        componentId: 'comp1',
        componentType: 'OpenResponse',
        type: 'Ideas',
        items: [
          { ideaId: 'idea_1', responses: [response(601), response(602)] },
          { ideaId: null, responses: [response(701)] }
        ],
        studentNamesDisplay: 'show',
        showComponentPrompt: false,
        prompt: 'Custom ideas prompt'
      };
      configServiceSpy.getConfig.mockReturnValue(of(mockIdeasConfig));

      store.init(1, 10, 'node1', 'comp1', 'OpenResponse', 'Ideas');

      expect(store.type()).toBe('Ideas');
      expect(store.isIdeaSelected('idea_1')).toBe(true);
      expect(store.isIdeaResponseSelected('idea_1', response(601))).toBe(true);
      expect(store.isIdeaResponseSelected('idea_1', response(602))).toBe(true);
      expect(store.isIdeaResponseSelected('unrelated', response(701))).toBe(true);
      expect(store.studentNamesDisplay()).toBe('show');
      expect(store.showComponentPrompt()).toBe(false);
      expect(store.prompt()).toBe('Custom ideas prompt');
      expect(store.hasSelections()).toBe(true);
    });

    it('should set showComponentPrompt and persist config', fakeAsync(() => {
      store.init(1, 10, 'node1', 'comp1', 'OpenResponse', 'Ideas');
      store.setShowComponentPrompt(false);
      expect(store.showComponentPrompt()).toBe(false);
      tick(1000);
      expect(configServiceSpy.saveConfig).toHaveBeenCalled();
      const payload = vi.mocked(configServiceSpy.saveConfig).mock.lastCall[0];
      expect(payload.showComponentPrompt).toBe(false);
    }));

    it('should not overwrite Ideas type even if an existing Discussion config was returned', () => {
      const mockDiscussionConfig: TeacherPresentationConfig = {
        id: 3,
        runId: 1,
        periodId: 10,
        nodeId: 'node1',
        componentId: 'comp1',
        componentType: 'OpenResponse',
        type: 'Discussion',
        items: [],
        studentNamesDisplay: 'hide',
        showComponentPrompt: true,
        prompt: null
      };
      configServiceSpy.getConfig.mockReturnValue(of(mockDiscussionConfig));

      store.init(1, 10, 'node1', 'comp1', 'OpenResponse', 'Ideas');

      expect(store.type()).toBe('Ideas');
      expect(store.hasSelections()).toBe(false);
    });

    it('should reset selections when switching from a period with config to a period without config', () => {
      const mockConfig: TeacherPresentationConfig = {
        id: 1,
        runId: 1,
        periodId: 10,
        nodeId: 'node1',
        componentId: 'comp1',
        componentType: 'OpenResponse',
        type: 'Ideas',
        items: [{ ideaId: 'idea_1', responses: [response(101)] }],
        studentNamesDisplay: 'show',
        showComponentPrompt: false,
        prompt: 'Period 1 prompt'
      };
      configServiceSpy.getConfig.mockReturnValue(of(mockConfig));
      store.init(1, 10, 'node1', 'comp1', 'OpenResponse', 'Ideas');

      expect(store.hasSelections()).toBe(true);
      expect(store.isIdeaSelected('idea_1')).toBe(true);
      expect(store.studentNamesDisplay()).toBe('show');
      expect(store.showComponentPrompt()).toBe(false);
      expect(store.prompt()).toBe('Period 1 prompt');

      // Now switch to period 20 which has no saved config (returns null or id: null)
      configServiceSpy.getConfig.mockReturnValue(of({ id: null } as any));
      store.init(1, 20, 'node1', 'comp1', 'OpenResponse', 'Ideas');

      expect(store.periodId()).toBe(20);
      expect(store.hasSelections()).toBe(false);
      expect(store.isIdeaSelected('idea_1')).toBe(false);
      expect(store.studentNamesDisplay()).toBe('hide');
      expect(store.showComponentPrompt()).toBe(true);
      expect(store.prompt()).toBeNull();
    });

    it('should cancel pending debounced autosave when switching period', fakeAsync(() => {
      configServiceSpy.getConfig.mockReturnValue(of(null));
      store.init(1, 10, 'node1', 'comp1', 'OpenResponse', 'Ideas');

      store.toggleIdea('idea_1');
      expect(store.hasSelections()).toBe(true);

      // Switch period before the 1000ms debounce fires
      tick(500);
      configServiceSpy.saveConfig.mockClear();
      store.init(1, 20, 'node1', 'comp1', 'OpenResponse', 'Ideas');

      // Finish remaining time from first period
      tick(600);
      expect(configServiceSpy.saveConfig).not.toHaveBeenCalled();
      expect(store.hasSelections()).toBe(false);
    }));
  });
});
