import { createHashRouter, Navigate, RouterProvider } from 'react-router-dom';
import { lazy, Suspense } from 'react';
import { AppShell } from './components/AppShell';
import { NAV } from './components/nav';
import { PersonaLoader } from './components/Persona';
import { AuthProvider, useAuth } from './lib/auth';
import Login from './pages/Login';
import ResetPassword from './pages/ResetPassword';
import ComingSoon from './pages/ComingSoon';

const Dashboard = lazy(() => import('./pages/Dashboard'));
const LessonPlanner = lazy(() => import('./pages/LessonPlanner'));
const DocumentEditor = lazy(() => import('./pages/DocumentEditor'));
const DocumentLibrary = lazy(() => import('./pages/DocumentLibrary'));
const TrainingCentre = lazy(() => import('./pages/TrainingCentre'));
const AIEngineSettings = lazy(() => import('./pages/AIEngineSettings'));
const PersonalSettings = lazy(() => import('./pages/PersonalSettings'));
const ExamCreator = lazy(() => import('./pages/ExamCreator'));
const ExamEditor = lazy(() => import('./pages/ExamEditor'));
const Classroom = lazy(() => import('./pages/Classroom'));

/** Protects every route. Data is additionally protected server-side by RLS and JWT checks. */
function Guard() {
  const { session, loading, recovery, clearRecovery } = useAuth();
  if (loading) return <PersonaLoader label="Opening Teacher Studio…" />;
  if (recovery) return <ResetPassword onDone={clearRecovery} />;
  if (!session) return <Login />;
  return <AppShell />;
}

const page = (el: JSX.Element) => <Suspense fallback={<PersonaLoader />}>{el}</Suspense>;

// Hash routing works on GitHub Pages sub-paths without server rewrites.
const router = createHashRouter([
  {
    element: <Guard />,
    children: [
      { path: '/', element: page(<Dashboard />) },
      { path: '/lesson-planner', element: page(<LessonPlanner />) },
      { path: '/training', element: page(<TrainingCentre />) },
      { path: '/documents', element: page(<DocumentLibrary />) },
      { path: '/documents/:id', element: page(<DocumentEditor />) },
      { path: '/ai-engine', element: page(<AIEngineSettings />) },
      { path: '/settings', element: page(<PersonalSettings />) },
      { path: '/exams', element: page(<ExamCreator />) },
      { path: '/exams/:id', element: page(<ExamEditor />) },
      { path: '/classroom', element: page(<Classroom />) },
      ...NAV.filter((n) => !n.ready).map((n) => ({ path: n.to, element: <ComingSoon item={n} /> })),
      { path: '*', element: <Navigate to="/" replace /> }
    ]
  }
]);

export default function App() {
  return (
    <AuthProvider>
      <RouterProvider router={router} />
    </AuthProvider>
  );
}

