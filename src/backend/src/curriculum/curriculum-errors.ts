import { notFound } from '../common/api-errors.js';

export const NO_CURRICULUM_MESSAGE = 'No curriculum for this program and cohort';

export const curriculumNotFound = () => notFound(NO_CURRICULUM_MESSAGE);

export const courseNotFound = () => notFound('No course has this code');
