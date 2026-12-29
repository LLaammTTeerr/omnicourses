import { MAX_GRADE } from './transcript-entry.js';

export const MAX_COMPONENTS = 8;
export const COMPONENT_NAME_MAX_LENGTH = 40;
export const MIN_COMPONENT_WEIGHT = 1;
export const TOTAL_COMPONENT_WEIGHT = 100;
export const MAX_COMPONENT_SCORE = MAX_GRADE;
export const COMPONENT_SCORE_DECIMAL_PLACES = 2;

export interface CourseAttempt {
  courseCode: string;
  termYear: number;
  termNumber: number;
}

export interface ComponentScore {
  name: string;
  weight: number;
  score: number | null;
}

export interface SavedComponentScore extends CourseAttempt, ComponentScore {
  position: number;
}

export interface SavedComponentScores {
  components: SavedComponentScore[];
}
