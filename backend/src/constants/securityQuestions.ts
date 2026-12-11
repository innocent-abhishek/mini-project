/**
 * Predefined Approved Personal Security Questions for PatentFind Password Recovery
 */

export const PREDEFINED_SECURITY_QUESTIONS = [
  'What was the name of your first school?',
  'What was the name of your childhood best friend?',
  'In which city were you born?',
  'What was your first pet\'s name?',
  'What was your favourite childhood subject?',
  'What was the name of your first teacher?',
  'What was your favourite childhood game?',
  'What was the first book you remember reading?',
  'What was the name of the street where you grew up?',
  'What was your childhood nickname?',
] as const;

export type PredefinedSecurityQuestion = (typeof PREDEFINED_SECURITY_QUESTIONS)[number];

export const REQUIRED_SECURITY_QUESTIONS_COUNT = 5;
