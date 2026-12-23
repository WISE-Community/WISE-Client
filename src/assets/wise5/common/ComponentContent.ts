import { CRaterRubric } from '../components/common/cRater/CRaterRubric';
import { QuestionBank } from '../components/peerChat/peer-chat-question-bank/QuestionBank';
import { DynamicPrompt } from '../directives/dynamic-prompt/DynamicPrompt';

export interface ComponentContent {
  id: string;
  ai?: {
    teacherSummarySystemPrompt?: string;
  };
  anonymizeResponses?: boolean;
  componentWidth?: number;
  connectedComponents?: any[];
  title?: string;
  constraints?: any[];
  cRaterRubric?: CRaterRubric;
  dynamicPrompt?: DynamicPrompt;
  excludeFromTotalScore?: boolean;
  maxScore?: number;
  maxSubmitCount?: number;
  prompt?: string;
  questionBank?: QuestionBank;
  rubric?: string;
  showSaveButton?: boolean;
  showSubmitButton?: boolean;
  tags?: string[];
  teacher?: ComponentTeacherContent;
  type: string;
}

export interface TeacherReflectionQuestion {
  id: string;
  text: string;
}

export interface TeacherPresentationConfig {
  prompt?: string;
}

export interface ComponentTeacherContent {
  presentation?: TeacherPresentationConfig;
  reflectionQuestions?: TeacherReflectionQuestion[];
}

export function hasConnectedComponent(
  content: ComponentContent,
  connectedComponentType: 'importWork' | 'showWork'
): boolean {
  return (
    content.connectedComponents != null &&
    content.connectedComponents.some((c) => c.type === connectedComponentType)
  );
}
