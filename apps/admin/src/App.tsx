import { Navigate, Route, Routes } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { AuthProvider, useAuth } from './auth';
import { BrandingProvider } from './branding';
import { Layout } from './components/Layout';
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { UsersPage } from './pages/UsersPage';
import { UserCreatePage } from './pages/UserCreatePage';
import { UserEditPage } from './pages/UserEditPage';
import { ClassesPage } from './pages/ClassesPage';
import {
  ClassEnrollPage,
  ClassGroupCreatePage,
  ClassLinkParentPage,
  ClassSectionCreatePage,
} from './pages/ClassFormsPages';
import {
  ClassGroupEditPage,
  ClassSectionEditPage,
} from './pages/ClassEditPages';
import { ClassRosterPage } from './pages/ClassRosterPage';
import { ClassStudentProgressPage } from './pages/ClassStudentProgressPage';
import { CoursesPage } from './pages/CoursesPage';
import {
  CourseCreatePage,
  CourseEditPage,
} from './pages/CourseFormsPages';
import { CourseCurriculumPage } from './pages/CourseCurriculumPage';
import { AttendancePage } from './pages/AttendancePage';
import { AttendanceTakePage } from './pages/AttendanceTakePage';
import { AnnouncementsPage } from './pages/AnnouncementsPage';
import { AnnouncementCreatePage } from './pages/AnnouncementCreatePage';
import { GradesPage } from './pages/GradesPage';
import { GradeCreatePage } from './pages/GradeCreatePage';
import { StudentGradesPage } from './pages/StudentGradesPage';
import { HomeworkPage } from './pages/HomeworkPage';
import { HomeworkCreatePage } from './pages/HomeworkCreatePage';
import { HomeworkDetailPage } from './pages/HomeworkDetailPage';
import { BrandingPage } from './pages/BrandingPage';
import { CommentsModerationPage } from './pages/CommentsModerationPage';
import { AuditLogsPage } from './pages/AuditLogsPage';
import { MessagesModerationPage } from './pages/MessagesModerationPage';
import { BranchesPage } from './pages/BranchesPage';
import { SemestersPage } from './pages/SemestersPage';
import { SemesterCreatePage } from './pages/SemesterCreatePage';
import { SchedulePage } from './pages/SchedulePage';
import {
  ScheduleCreatePage,
  ScheduleEditPage,
} from './pages/ScheduleFormsPages';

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
          <Route path="users/new" element={<UserCreatePage />} />
          <Route path="users/:id/edit" element={<UserEditPage />} />
          <Route path="classes" element={<ClassesPage />} />
          <Route path="classes/new-group" element={<ClassGroupCreatePage />} />
          <Route path="classes/new-section" element={<ClassSectionCreatePage />} />
          <Route path="classes/enroll" element={<ClassEnrollPage />} />
          <Route path="classes/link-parent" element={<ClassLinkParentPage />} />
          <Route path="classes/groups/:id/edit" element={<ClassGroupEditPage />} />
          <Route path="classes/:id/roster" element={<ClassRosterPage />} />
          <Route
            path="classes/:id/students/:studentId/progress"
            element={<ClassStudentProgressPage />}
          />
          <Route path="classes/:id/edit" element={<ClassSectionEditPage />} />
          <Route path="courses" element={<CoursesPage />} />
          <Route path="courses/new" element={<CourseCreatePage />} />
          <Route path="courses/:id/edit" element={<CourseEditPage />} />
          <Route
            path="courses/:id/curriculum"
            element={<CourseCurriculumPage />}
          />
          <Route path="attendance" element={<AttendancePage />} />
          <Route path="attendance/take" element={<AttendanceTakePage />} />
          <Route path="announcements" element={<AnnouncementsPage />} />
          <Route path="announcements/new" element={<AnnouncementCreatePage />} />
          <Route
            path="announcements/:id/edit"
            element={<AnnouncementCreatePage />}
          />
          <Route path="grades" element={<GradesPage />} />
          <Route path="grades/new" element={<GradeCreatePage />} />
          <Route
            path="grades/students/:studentId"
            element={<StudentGradesPage />}
          />
          <Route path="grades/:id/edit" element={<GradeCreatePage />} />
          <Route path="semesters" element={<SemestersPage />} />
          <Route path="semesters/new" element={<SemesterCreatePage />} />
          <Route path="homework" element={<HomeworkPage />} />
          <Route path="homework/new" element={<HomeworkCreatePage />} />
          <Route path="homework/:id" element={<HomeworkDetailPage />} />
          <Route path="schedule" element={<SchedulePage />} />
          <Route path="schedule/new" element={<ScheduleCreatePage />} />
          <Route path="schedule/:id/edit" element={<ScheduleEditPage />} />
          <Route path="comments" element={<CommentsModerationPage />} />
          <Route path="audit" element={<AuditLogsPage />} />
          <Route path="messages" element={<MessagesModerationPage />} />
          <Route path="branches" element={<BranchesPage />} />
          <Route path="branding" element={<BrandingPage />} />
        </Route>
      </Routes>
    </AuthProvider>
  );
}
