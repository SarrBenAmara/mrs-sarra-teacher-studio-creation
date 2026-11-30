import type { LessonDocument } from '../lessonSchema';

/** Test fixture only (mirrors the structure of the original Canva sample). Not used as template content. */
export const SAMPLE_LESSON: LessonDocument = {
  schemaVersion: 1,
  docType: 'lesson_plan',
  meta: {
    title: 'Tourism Vocabulary and Reading Comprehension',
    subject: 'English — Cambridge Global English',
    yearGroup: 'Year 9',
    date: '4 November 2026',
    teacher: 'Mrs Sarra Ben Amara',
    school: '',
    curriculum: 'Cambridge Global English Stage 9',
    unit: 'Unit 3: Tourism',
    topic: 'Unit 3: Tourism — 3.1 On Holiday / 3.2 A Holiday to Remember',
    durationMinutes: 90,
    sessions: 2,
    lessonType: 'Vocabulary consolidation and reading comprehension'
  },
  sections: [
    { id: 'objectives', kind: 'learning_objectives', title: 'Learning objectives', durationMinutes: null, blocks: [
      { type: 'paragraph', text: 'By the end of the lesson, students will be able to:' },
      { type: 'bullets', style: 'target', items: [
        'Identify and correctly use compound nouns associated with holidays, tourism and recreational activities.',
        'Recognise vocabulary related to European art, architecture and historical landmarks.',
        'Read and understand a travel blog, identifying key information and supporting details.'
      ] } ] },
    { id: 'general', kind: 'general_information', title: 'General information', durationMinutes: null, blocks: [
      { type: 'keyValue', pairs: [
        { key: 'Duration', value: '90 minutes (2 × 45 minutes)' },
        { key: 'Teacher', value: 'Mrs Sarra Ben Amara' },
        { key: 'Lesson type', value: 'Vocabulary consolidation and reading comprehension' } ] } ] },
    { id: 'materials', kind: 'materials', title: 'Materials', durationMinutes: null, blocks: [
      { type: 'bullets', style: 'dot', items: ["Cambridge Global English Stage 9 Learner's Book", 'Cambridge Global English Stage 9 Workbook', 'English notebooks and writing materials', 'Whiteboard and markers'] } ] },
    { id: 'intro', kind: 'introduction', title: 'Introduction — 5 minutes', durationMinutes: 5, blocks: [
      { type: 'paragraph', text: 'The teacher will begin by briefly revisiting the previous lesson on tourism. Students will be invited to recall holiday destinations, recreational activities and travel experiences discussed during their introductory speaking, writing and listening activities. The teacher will ask students to identify examples of activities people can enjoy while travelling and introduce the idea that tourism also involves discovering historical landmarks, architecture and cultural heritage.' } ] },
    { id: 'part-a', kind: 'development', title: 'Part A — Workbook page 40 (20 minutes)', durationMinutes: 20, blocks: [
      { type: 'paragraph', text: 'Students will independently complete **Exercises 1 and 2** from Section 3.1, On Holiday. In Exercise 1, students will match words to form compound nouns such as beach umbrella, swimming pool, theme park and first-aid kit, then use them to complete the sentences. In Exercise 2, students will complete a campsite advertisement using the vocabulary provided.' },
      { type: 'table', columns: ['Time', 'Teacher', 'Students'], rows: [
        ['0–5 min', 'Explains the task and models one example on the board.', 'Listen and ask clarifying questions.'],
        ['5–15 min', 'Monitors and supports individual students.', 'Complete Exercise 1 individually.'],
        ['15–20 min', 'Leads whole-class correction.', 'Explain their vocabulary choices.'] ] } ] },
    { id: 'part-b', kind: 'development', title: 'Part B — Workbook page 41 (25 minutes)', durationMinutes: 25, blocks: [
      { type: 'paragraph', text: 'Students will proceed to Section 3.2, A Holiday to Remember. In Exercise 1, students will examine photographs of historical buildings and match the appropriate vocabulary and architectural descriptions, including amphitheatre, arches, frescoes, castle and palace.' } ] },
    { id: 'reading', kind: 'engagement', title: 'Reading — 25 minutes', durationMinutes: 25, blocks: [
      { type: 'paragraph', text: "Students will open their Learner's Book to pages 58–59 and read Elena's travel blog about her holiday in Italy, focusing on her experiences, the places she visited and the cultural and architectural features she discovered." } ] },
    { id: 'writing', kind: 'assimilation', title: 'Writing task — 15 minutes', durationMinutes: 15, blocks: [
      { type: 'paragraph', text: 'Students will write a paragraph of approximately 70–90 words imagining that they have visited a historical or cultural destination.' } ] },
    { id: 'diff', kind: 'differentiation', title: 'Differentiation', durationMinutes: null, blocks: [
      { type: 'keyValue', pairs: [
        { key: 'Support', value: 'Provide a word bank and a sentence frame for the writing task.' },
        { key: 'Challenge', value: 'Students compare two destinations using at least five lesson vocabulary items.' } ] } ] },
    { id: 'homework', kind: 'homework', title: 'Homework', durationMinutes: null, blocks: [
      { type: 'paragraph', text: 'Workbook page 41, Challenge Exercise 3: write a short blog post about visiting one of the historical places illustrated on the page.' } ] },
    { id: 'notes', kind: 'teacher_notes', title: 'Teacher notes', durationMinutes: null, blocks: [
      { type: 'numbered', items: ['Collect notebooks at the end of class.', 'Provide written feedback on the independent writing task.'] } ] }
  ],
  verificationNotes: []
};

/** A deliberately long lesson to exercise pagination, table header repetition and row splitting. */
export function longLesson(): LessonDocument {
  const para = 'Students work in pairs to discuss the reading passage, then individually annotate the key ideas, unfamiliar vocabulary and the writer’s attitude, using evidence from the text to justify every answer they give. ';
  return {
    ...SAMPLE_LESSON,
    meta: { ...SAMPLE_LESSON.meta, title: 'Long pagination test', topic: 'A very long topic title to check that the information grid wraps onto several lines without overlapping anything else on the page' },
    sections: [
      ...SAMPLE_LESSON.sections,
      { id: 'long-text', kind: 'custom', title: 'Extended development with a very long heading that must wrap across more than one line in the section bar', durationMinutes: null, blocks: [
        { type: 'paragraph', text: para.repeat(14) },
        { type: 'bullets', style: 'dot', items: Array.from({ length: 12 }, (_, i) => `Activity step ${i + 1}: ${para}`) } ] },
      { id: 'big-table', kind: 'custom', title: 'Timed plan table', durationMinutes: null, blocks: [
        { type: 'table', columns: ['Time', 'Stage', 'Teacher activity', 'Student activity'], rows: Array.from({ length: 30 }, (_, i) => [`${i * 3}–${i * 3 + 3}`, `Stage ${i + 1}`, para.slice(0, 80 + (i % 4) * 40), para.slice(0, 60 + (i % 3) * 50)]) },
        { type: 'table', columns: ['Huge cell'], rows: [[para.repeat(30)]] } ] }
    ]
  };
}

export const SHORT_LESSON: LessonDocument = {
  ...SAMPLE_LESSON,
  meta: { ...SAMPLE_LESSON.meta, title: 'Short', topic: 'Short test' },
  sections: [SAMPLE_LESSON.sections[0]]
};
