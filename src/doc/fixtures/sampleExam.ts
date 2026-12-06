import type { ExamDocument } from '../examSchema';
import { defaultInformation, defaultInstructions } from '../examSchema';

/** Test fixture modelled on the Year 9 Science mid-term (structure only). */
export function sampleExam(diagram: { dataUrl: string; width: number; height: number } | null): ExamDocument {
  return {
    schemaVersion: 1,
    docType: 'exam',
    meta: {
      title: 'Science -MidTerm-', subject: 'Science', yearGroup: 'Year 9', examType: 'Mid-Term Examination',
      teacher: 'Mrs Sarra Ben Amara', date: '', durationMinutes: 90, totalMarks: 100,
      materials: 'No additional materials are needed.', instructions: defaultInstructions('Science'),
      information: defaultInformation(100), markStyle: 'brackets', showPartMarks: true, sen: false, largePrint: false
    },
    parts: [
      { id: 'pa', title: 'Biology', questions: [
        { id: 'q1', kind: 'mcq', title: 'Multiple choice', instructions: 'Circle ONE answer for each question. (1 mark each)', marks: 4, image: null, items: [
          { id: 'a', stem: 'Which structure controls what enters and leaves a plant cell?', options: ['Cell wall', 'Cell surface membrane', 'Vacuole', 'Chloroplast'], answer: 1 },
          { id: 'b', stem: 'Which substance absorbs light energy for photosynthesis?', options: ['Oxygen', 'Nitrogen', 'Carbon dioxide', 'Chlorophyll'], answer: 3 },
          { id: 'c', stem: 'Which process returns carbon dioxide to the atmosphere from living organisms?', options: ['Feeding', 'Respiration', 'Absorption', 'Transpiration'], answer: 1 },
          { id: 'd', stem: 'Which organisms break down dead material?', options: ['Decomposers', 'Producers only', 'Herbivores only', 'Predators only'], answer: 0 } ] },
        { id: 'q2', kind: 'shortAnswer', title: 'Definitions', instructions: 'Define the term accurately.', marks: 3, image: null, items: [
          { id: 'a', label: '', prompt: 'Define **decomposition**.', marks: 3, lines: 2, working: false, answer: 'The breakdown of dead organic matter by microorganisms (decomposers), releasing carbon dioxide and nutrients.' } ] },
        { id: 'q3', kind: 'diagram', title: 'Diagram labelling', instructions: 'Use the diagram below. Label the following structures.', marks: 6, image: diagram ? { size: 70, align: 'left' as const, caption: '', ...diagram } : null,
          points: [{ x: 0.2, y: 0.12 }, { x: 0.5, y: 0.1 }, { x: 0.6, y: 0.5 }, { x: 0.15, y: 0.4 }, { x: 0.8, y: 0.7 }, { x: 0.5, y: 0.95 }],
          answers: ['Cell wall', 'Cell membrane', 'Nucleus', 'Chloroplast', 'Vacuole', 'Cytoplasm'], showWordBox: false },
        { id: 'q4', kind: 'shortAnswer', title: 'Scientific understanding', instructions: '', marks: 4, image: null, items: [
          { id: 'a', label: '1.', prompt: 'Plants have tiny openings, mainly on the surfaces of their leaves. What are these openings called?', marks: 2, lines: 1, working: false, answer: 'Stomata' },
          { id: 'b', label: '2.', prompt: 'Explain the role of these openings in photosynthesis and gas exchange.', marks: 2, lines: 2, working: false, answer: 'They let carbon dioxide in for photosynthesis and oxygen and water vapour out.' } ] },
        { id: 'q5', kind: 'matching', title: 'Matching', instructions: 'Match each process (1–3) to its description (A–C). (2 marks each)', marks: 6, image: null,
          left: ['Feeding', 'Respiration', 'Decomposition'],
          right: ['Carbon compounds in dead matter are broken down by microorganisms.', 'Carbon passes from one organism to another when it is eaten.', 'Carbon dioxide is released when cells break down food to release energy.'],
          answers: [1, 2, 0], showLetters: true },
        { id: 'q6', kind: 'shortAnswer', title: 'Carbon cycle reasoning', instructions: '', marks: 12, image: null, items: [
          { id: 'a', label: '', prompt: 'Name TWO stores of carbon in the carbon cycle.', marks: 2, lines: 2, working: false, answer: 'Any two: atmosphere, oceans, fossil fuels, living organisms, soil.' },
          { id: 'b', label: '', prompt: 'Explain how carbon moves from a plant to an animal and then back into the atmosphere.', marks: 6, lines: 5, working: false, answer: 'Feeding transfers carbon compounds; respiration in the animal releases CO2.' },
          { id: 'c', label: '', prompt: 'Explain why decomposers are important in recycling carbon.', marks: 4, lines: 4, working: false, answer: 'They break down dead material, releasing CO2 by respiration.' } ] } ] },
      { id: 'pb', title: 'Chemistry', questions: [
        { id: 'q7', kind: 'trueFalse', title: 'True or false', instructions: 'Circle True or False.', marks: 3, image: null, justify: false, items: [
          { id: 'a', statement: 'Electrons have a negative charge.', answer: true, explanation: '' },
          { id: 'b', statement: 'Neutrons are found outside the nucleus.', answer: false, explanation: 'They are in the nucleus.' },
          { id: 'c', statement: 'A neutral atom has equal numbers of protons and electrons.', answer: true, explanation: '' } ] },
        { id: 'q8', kind: 'gapFill', title: 'Fill in the blanks', instructions: 'Use the words in the box.', marks: 4, image: null, wordBank: true, extraWords: ['shell'],
          text: 'An atom has a central [[nucleus]] containing [[protons]] and neutrons. [[Electrons]] move around it. The atomic number is the number of [[protons]].' } ] },
      { id: 'pc', title: 'Physics', questions: [
        { id: 'q9', kind: 'shortAnswer', title: 'Calculations', instructions: 'Show formula, substitution, answer and correct units. (6 marks each)', marks: 12, image: null, items: [
          { id: 'a', label: '', prompt: 'A metal block has a mass of 270 g and a volume of 100 cm³. Calculate its density.', marks: 6, lines: 4, working: true, answer: 'ρ = m/V = 270/100 = 2.7 g/cm³' },
          { id: 'b', label: '', prompt: 'A liquid has density 0.8 g/cm³ and volume 250 cm³. Calculate its mass.', marks: 6, lines: 4, working: true, answer: 'm = ρV = 0.8 × 250 = 200 g' } ] },
        { id: 'q10', kind: 'writing', title: 'Extended answer', instructions: '', marks: 46, image: null, prompt: 'Describe an experiment to measure the density of an irregular stone.', lines: 10, guidance: 'Mass on balance; volume by displacement; density = mass/volume; units; repeat.' } ] }
    ],
    verificationNotes: []
  };
}
