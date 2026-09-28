import { Navigate, Route, Routes } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { AuthProvider, useAuth } from './auth';
import { BrandingProvider } from './branding';
import { Layout } from './components/Layout';
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { UsersPage } from './pages/UsersPage';
import { ClassesPage } from './pages/ClassesPage';
import { AttendancePage } from './pages/AttendancePage';
import { AnnouncementsPage } from './pages/AnnouncementsPage';
import { GradesPage } from './pages/GradesPage';
import { HomeworkPage } from './pages/HomeworkPage';
import { BrandingPage } from './pages/BrandingPage';
import { SemestersPage } from './pages/SemestersPage';

function Protected({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const { t } = useTranslation();
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center es-muted">
        {t('common.loading')}
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  return <BrandingProvider>{children}</BrandingProvider>;
}

export default function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route
          path="/"
          element={
            <Protected>
              <Layout />
            </Protected>
          }
        >
          <Route index element={<DashboardPage />} />
          <Route path="users" element={<UsersPage />} />
          <Route path="classes" element={<ClassesPage />} />
          <Route path="attendance" element={<AttendancePage />} />
          <Route path="announcements" element={<AnnouncementsPage />} />
          <Route path="grades" element={<GradesPage />} />
          <Route path="semesters" element={<SemestersPage />} />
          <Route path="homework" element={<HomeworkPage />} />
          <Route path="branding" element={<BrandingPage />} />
        </Route>
      </Routes>
    </AuthProvider>
  );
}
