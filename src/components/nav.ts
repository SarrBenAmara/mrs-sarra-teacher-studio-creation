import {
  BookOpen, Brain, CalendarCheck, ClipboardCheck, Cpu, FileText, FolderOpen, Gamepad2, GraduationCap,
  LayoutDashboard, LayoutTemplate, MonitorPlay, Presentation, UserCog, type LucideIcon
} from 'lucide-react';

export interface NavItem { to: string; label: string; icon: LucideIcon; ready: boolean; phase?: number; blurb: string }

/** Complete navigation. Modules that are not yet functional are clearly marked "Soon". */
export const NAV: NavItem[] = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, ready: true, blurb: 'Your teaching overview.' },
  { to: '/lesson-planner', label: 'Lesson Planner', icon: CalendarCheck, ready: true, blurb: 'Create professional, ready-to-print lesson plans.' },
  { to: '/training', label: 'AI Training Centre', icon: Brain, ready: true, blurb: 'Teach your AI your rules and preferences.' },
  { to: '/knowledge', label: 'Knowledge Library', icon: BookOpen, ready: false, phase: 2, blurb: 'Upload textbooks, curricula and resources so the AI can cite them.' },
  { to: '/templates', label: 'Template Studio', icon: LayoutTemplate, ready: false, phase: 2, blurb: 'Create and customise document templates and branding.' },
  { to: '/worksheets', label: 'Worksheet Creator', icon: FileText, ready: false, phase: 2, blurb: 'Generate differentiated worksheets with answer keys.' },
  { to: '/exams', label: 'Exam Creator', icon: ClipboardCheck, ready: false, phase: 2, blurb: 'Build examinations with marking schemes and adapted versions.' },
  { to: '/presentations', label: 'Presentation Creator', icon: Presentation, ready: false, phase: 3, blurb: 'Create classroom-ready slide decks.' },
  { to: '/games', label: 'Educational Games', icon: Gamepad2, ready: false, phase: 3, blurb: 'Brain Battle, Memory Match, Word Quest and more.' },
  { to: '/academic', label: 'Academic Management', icon: GraduationCap, ready: false, phase: 3, blurb: 'Classes, grades, progress tracking and reports.' },
  { to: '/classroom', label: 'Interactive Classroom', icon: MonitorPlay, ready: false, phase: 4, blurb: 'Share content and run live activities with students.' },
  { to: '/documents', label: 'Document Library', icon: FolderOpen, ready: true, blurb: 'All your saved documents.' },
  { to: '/ai-engine', label: 'AI Engine Settings', icon: Cpu, ready: true, blurb: 'Choose and test your AI provider.' },
  { to: '/settings', label: 'Personal Settings', icon: UserCog, ready: true, blurb: 'Profile, appearance and backups.' }
];
