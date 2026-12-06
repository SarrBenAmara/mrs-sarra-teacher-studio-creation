import { KIND_LABELS, defaultInformation, defaultInstructions, type ExamDocument, type ExamMeta, type Question, type QuestionKind } from './examSchema';

export const uid = () => Math.random().toString(36).slice(2, 10);

const INSTR: Partial<Record<QuestionKind, string>> = {
  mcq: 'Circle ONE answer for each question.',
  trueFalse: 'Circle True or False.',
  matching: 'Match each item to the correct answer. Draw a line or write the letter in the box.',
  gapFill: 'Use the words in the box to complete the text.',
  diagram: 'Use the diagram below. Label the following structures.',
  shortAnswer: ''
};

/** A new, editable question of the chosen type with sensible defaults. */
export function newQuestion(kind: QuestionKind, marks = 4): Question {
  const base = { id: uid(), title: KIND_LABELS[kind].split(' /')[0].replace(' (no marks)', ''), instructions: INSTR[kind] ?? '', marks, image: null };
  switch (kind) {
    case 'mcq':
      return { ...base, kind, items: [{ id: uid(), stem: 'Question…', options: ['Option A', 'Option B', 'Option C', 'Option D'], answer: 0 }] };
    case 'trueFalse':
      return { ...base, kind, justify: false, items: [{ id: uid(), statement: 'Statement…', answer: true, explanation: '' }] };
    case 'shortAnswer':
      return { ...base, kind, title: 'Short answer', items: [{ id: uid(), label: '', prompt: 'Question…', marks: null, lines: 2, working: false, answer: '' }] };
    case 'matching':
      return { ...base, kind, left: ['Term 1', 'Term 2', 'Term 3'], right: ['Description A', 'Description B', 'Description C'], answers: [0, 1, 2], showLetters: true };
    case 'gapFill':
      return { ...base, kind, text: 'Write the text here and put each gap in double brackets, like [[answer]].', wordBank: true, extraWords: [] };
    case 'diagram':
      return { ...base, kind, points: [], answers: [], showWordBox: false };
    case 'passage':
      return { ...base, kind, title: 'Read the text below.', marks: 0, text: 'Paste the reading passage here.', source: '' };
    case 'writing':
      return { ...base, kind, title: 'Writing', prompt: 'Writing task…', lines: 12, guidance: '' };
  }
}

export function blankExam(meta: Partial<ExamMeta> & { title: string; totalMarks: number }): ExamDocument {
  const subject = meta.subject ?? '';
  return {
    schemaVersion: 1,
    docType: 'exam',
    meta: {
      subject, yearGroup: '', examType: 'Mid-Term Examination', teacher: '', date: '', durationMinutes: 90,
      materials: 'No additional materials are needed.', markStyle: 'brackets', showPartMarks: true, sen: false, largePrint: false,
      instructions: defaultInstructions(subject), information: defaultInformation(meta.totalMarks, meta.markStyle ?? 'brackets'),
      ...meta
    },
    parts: [{ id: uid(), title: '', questions: [] }],
    verificationNotes: []
  };
}
