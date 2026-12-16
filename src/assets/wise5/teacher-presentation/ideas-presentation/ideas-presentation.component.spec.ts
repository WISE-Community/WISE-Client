import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { IdeasPresentationComponent } from './ideas-presentation.component';
import { TeacherPresentationSelectionStore } from '../state/teacher-presentation-selection.store';
import { TeacherPresentationConfigService } from '../services/teacher-presentation-config.service';
import { IdeasPresentationResponse } from '../models/teacher-presentation-config';
import { ConfigService } from '../../services/configService';
import { AnonymizerService } from '../../services/anonymizerService';
import { CRaterService } from '../../services/cRaterService';
import { CRaterRubric } from '../../components/common/cRater/CRaterRubric';
import { CRaterIdea } from '../../components/common/cRater/CRaterIdea';
import { branchPathBackgroundColors } from '../../common/color/color';
import { Renderer2 } from '@angular/core';

describe('IdeasPresentationComponent', () => {
  let component: IdeasPresentationComponent;
  let fixture: ComponentFixture<IdeasPresentationComponent>;
  let store: TeacherPresentationSelectionStore;

  const mockRubric = new CRaterRubric({
    ideas: [
      new CRaterIdea('idea_1', true, 'Photosynthesis uses light'),
      new CRaterIdea('idea_2', true, 'Plants absorb carbon dioxide')
    ]
  });

  const message = (
    workgroupId: number,
    responseTimestamp: number | null,
    text: string
  ): IdeasPresentationResponse => ({ studentWorkId: 101, workgroupId, responseTimestamp, text });
  const aliceFirst = message(1, 1000, 'Light is absorbed by chlorophyll');
  const aliceSecond = message(1, 2000, 'Chlorophyll is green');
  const bob = message(2, 3000, 'CO2 enters through the leaves');

  beforeEach(async () => {
    const configServiceSpy = {
      getRunId: vi.fn().mockName('ConfigService.getRunId'),
      getClassmateUserInfos: vi.fn().mockName('ConfigService.getClassmateUserInfos')
    };
    configServiceSpy.getRunId.mockReturnValue(1);
    configServiceSpy.getClassmateUserInfos.mockReturnValue([
      { workgroupId: 1, displayNames: 'Alice' },
      { workgroupId: 2, displayNames: 'Bob' }
    ]);
    const cRaterServiceSpy = {
      getCRaterRubric: vi.fn().mockName('CRaterService.getCRaterRubric')
    };
    cRaterServiceSpy.getCRaterRubric.mockReturnValue(mockRubric);
    const presentationConfigServiceSpy = {
      getConfig: vi.fn().mockName('TeacherPresentationConfigService.getConfig'),
      saveConfig: vi.fn().mockName('TeacherPresentationConfigService.saveConfig')
    };
    presentationConfigServiceSpy.getConfig.mockReturnValue(of(null));

    await TestBed.configureTestingModule({
      imports: [IdeasPresentationComponent],
      providers: [
        AnonymizerService,
        TeacherPresentationSelectionStore,
        { provide: TeacherPresentationConfigService, useValue: presentationConfigServiceSpy },
        { provide: ConfigService, useValue: configServiceSpy },
        { provide: CRaterService, useValue: cRaterServiceSpy }
      ]
    }).compileComponents();

    store = TestBed.inject(TeacherPresentationSelectionStore);
    store.init(1, 10, 'node1', 'comp1', 'DialogGuidance', 'Ideas');

    fixture = TestBed.createComponent(IdeasPresentationComponent);
    component = fixture.componentInstance;
    component.nodeId = 'node1';
    component.component = { id: 'comp1', type: 'DialogGuidance' };
    component.periodId = 10;
    component.store = store;
  });

  it('should present a selected idea category without responses', () => {
    store.selectedIdeaIds.set(new Set(['idea_1']));
    fixture.detectChanges();

    const sections = fixture.nativeElement.querySelectorAll('.idea-section');
    expect(sections.length).toBe(1);
    expect(sections[0].textContent).toContain('Photosynthesis uses light');
    expect(sections[0].querySelectorAll('.response-card').length).toBe(0);
  });

  it('should present only the selected messages from the stored snapshots', () => {
    store.selectedIdeaIds.set(new Set(['idea_1']));
    store.selectedIdeaResponseMap.set(new Map([['idea_1', new Map([['1:1000', aliceFirst]])]]));
    fixture.detectChanges();

    const cards = fixture.nativeElement.querySelectorAll('.response-card');
    expect(cards.length).toBe(1);
    expect(cards[0].textContent).toContain('Light is absorbed by chlorophyll');
    expect(cards[0].textContent).not.toContain('Chlorophyll is green');
  });

  it('should present several messages by the same workgroup under one idea', () => {
    store.selectedIdeaIds.set(new Set(['idea_1']));
    store.selectedIdeaResponseMap.set(
      new Map([
        [
          'idea_1',
          new Map([
            ['1:1000', aliceFirst],
            ['1:2000', aliceSecond]
          ])
        ]
      ])
    );
    fixture.detectChanges();

    const cards = fixture.nativeElement.querySelectorAll('.response-card');
    expect(cards.length).toBe(2);
    expect(cards[0].textContent).toContain('Light is absorbed by chlorophyll');
    expect(cards[1].textContent).toContain('Chlorophyll is green');
  });

  it('should present each standalone response as its own separate card without an idea category card', () => {
    store.standaloneResponses.set(
      new Map([
        ['1:1000', aliceFirst],
        ['2:3000', bob]
      ])
    );
    fixture.detectChanges();

    const sections = fixture.nativeElement.querySelectorAll('.idea-section');
    expect(sections.length).toBe(2);
    expect(sections[0].querySelector('.idea-category-card')).toBeNull();
    expect(sections[1].querySelector('.idea-category-card')).toBeNull();
    const cards = fixture.nativeElement.querySelectorAll('.response-card');
    expect(cards.length).toBe(2);
    expect(cards[0].textContent).toContain('Light is absorbed by chlorophyll');
    expect(cards[1].textContent).toContain('CO2 enters through the leaves');
  });

  it('should respect studentNamesDisplayMode', () => {
    store.selectedIdeaIds.set(new Set(['idea_1']));
    store.selectedIdeaResponseMap.set(new Map([['idea_1', new Map([['1:1000', aliceFirst]])]]));

    component.studentNamesDisplayMode = 'hide';
    fixture.detectChanges();
    let card = fixture.nativeElement.querySelector('.response-card');
    expect(card.textContent).not.toContain('Alice');
    expect(card.textContent).not.toContain('Anonymous');
    expect(card.querySelector('mat-icon')).toBeNull();

    component.studentNamesDisplayMode = 'anonymize';
    fixture.detectChanges();
    card = fixture.nativeElement.querySelector('.response-card');
    expect(card.textContent).toContain('Anonymous Tiger');
    expect(card.textContent).not.toContain('Alice');
    expect(card.querySelector('mat-icon')?.textContent.trim()).toBe('account_circle');

    component.studentNamesDisplayMode = 'show';
    fixture.detectChanges();
    card = fixture.nativeElement.querySelector('.response-card');
    expect(card.textContent).toContain('Alice');
    expect(card.querySelector('mat-icon')?.textContent.trim()).toBe('account_circle');
  });

  it('should assign period-scoped anonymous names consistently and cache them lazily', () => {
    const anonymizerService = TestBed.inject(AnonymizerService);
    const getNameSpy = vi.spyOn(anonymizerService, 'getAnonymousWorkgroupName');
    const unknownWorkgroup = message(42, 4000, 'Plants need water');
    store.standaloneResponses.set(
      new Map([
        ['1:1000', aliceFirst],
        ['1:2000', aliceSecond],
        ['2:3000', bob],
        ['42:4000', unknownWorkgroup]
      ])
    );

    component.studentNamesDisplayMode = 'hide';
    fixture.detectChanges();
    expect(getNameSpy).not.toHaveBeenCalled();

    component.studentNamesDisplayMode = 'show';
    fixture.detectChanges();
    expect(getNameSpy).not.toHaveBeenCalled();

    component.studentNamesDisplayMode = 'anonymize';
    fixture.detectChanges();

    const cards = fixture.nativeElement.querySelectorAll('.response-card');
    expect(cards.length).toBe(4);
    expect(cards[0].textContent).toContain('Anonymous Tiger');
    expect(cards[1].textContent).toContain('Anonymous Tiger');
    expect(cards[2].textContent).toContain('Anonymous Lion');
    expect(cards[3].textContent).toContain('Anonymous Fox');
    expect(getNameSpy).toHaveBeenCalledTimes(3);

    fixture.detectChanges();
    expect(getNameSpy).toHaveBeenCalledTimes(3);
  });

  it('should render selected responses inside the idea-category-card when category is selected', () => {
    store.selectedIdeaIds.set(new Set(['idea_1']));
    store.selectedIdeaResponseMap.set(new Map([['idea_1', new Map([['1:1000', aliceFirst]])]]));
    fixture.detectChanges();

    const categoryCard = fixture.nativeElement.querySelector('.idea-category-card');
    expect(categoryCard).not.toBeNull();
    const nestedResponseCards = categoryCard.querySelectorAll('.response-card');
    expect(nestedResponseCards.length).toBe(1);
    expect(nestedResponseCards[0].textContent).toContain('Light is absorbed by chlorophyll');
  });

  it('should apply distinct pastel background colors from branchPathBackgroundColors to each card before repeating', () => {
    const setStyle = vi.spyOn(fixture.componentRef.injector.get(Renderer2), 'setStyle');
    store.selectedIdeaIds.set(new Set(['idea_1', 'idea_2']));
    store.standaloneResponses.set(
      new Map([
        ['1:1000', aliceFirst],
        ['2:3000', bob]
      ])
    );
    fixture.detectChanges();

    const sections = fixture.nativeElement.querySelectorAll('.idea-section');
    expect(sections.length).toBe(4);

    const cards: HTMLElement[] = [
      sections[0].querySelector('.idea-category-card'),
      sections[1].querySelector('.idea-category-card'),
      sections[2].querySelector('.response-card'),
      sections[3].querySelector('.response-card')
    ];
    const colors = cards.map((card, index) => {
      const callIndex = setStyle.mock.calls.findIndex(
        (call) =>
          call[0] === card &&
          call[1] === 'background-color' &&
          call[2] === component['getCardBackgroundColor'](index)
      );
      expect(callIndex).toBeGreaterThanOrEqual(0);
      return setStyle.mock.calls[callIndex][2];
    });
    expect(new Set(colors).size).toBe(4);
    expect(component['getCardBackgroundColor'](0)).toBe(
      component['getCardBackgroundColor'](branchPathBackgroundColors.length)
    );
  });
});
