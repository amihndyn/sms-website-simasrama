import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { FirstLoginPasswordModal } from './components/auth/FirstLoginPasswordModal';
import { LoginView } from './components/auth/LoginView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AppShell } from './components/layout/AppShell';
import { ActivitiesView } from './components/modules/ActivitiesView';
import {
  AnnouncementsView,
  AuditLogsView,
  SettingsView,
} from './components/modules/AdminExtrasView';
import { AttendanceView } from './components/modules/AttendanceView';
import { CleaningView } from './components/modules/CleaningView';
import { CounselingView } from './components/modules/CounselingView';
import { DashboardView } from './components/modules/DashboardView';
import { DisciplineView } from './components/modules/DisciplineView';
import { DormsView } from './components/modules/DormsView';
import { FacilitiesView } from './components/modules/FacilitiesView';
import { LeavesView } from './components/modules/LeavesView';
import { ReportsView } from './components/modules/ReportsView';
import { StudentsView } from './components/modules/StudentsView';
import { UsersView } from './components/modules/UsersView';
import { ToastProvider } from './components/ui/ToastProvider';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { getNavForRole } from './lib/permissions';
import type { ModuleKey } from './types/simas';

function SimasRouter() {
  const { firebaseUser, profile, authReady } = useAuth();
  const [activeModule, setActiveModule] = useState<ModuleKey>('dashboard');

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F5F0E6] flex flex-col items-center justify-center gap-4 p-6">
        <img
          src="/src/assets/images/pesantren_emblem_1797992149786.jpg"
          alt="Lambang SIMAS Pesantren"
          referrerPolicy="no-referrer"
          className="w-14 h-14 rounded-xl object-cover border border-[#C6A66B]"
        />
        <div className="flex items-center gap-2 text-sm font-medium text-[#243B64]">
          <Loader2 className="w-4 h-4 animate-spin text-[#947439]" />
          <span>Memuat sesi SIMAS Pesantren...</span>
        </div>
      </div>
    );
  }

  if (!firebaseUser || !profile) {
    return <LoginView />;
  }

  const allowedKeys = getNavForRole(profile.role).map((item) => item.key);
  const safeModule: ModuleKey = allowedKeys.includes(activeModule) ? activeModule : 'dashboard';

  const renderModule = () => {
    switch (safeModule) {
      case 'dashboard':
        return <DashboardView onNavigate={setActiveModule} />;
      case 'users':
        return <UsersView />;
      case 'students':
        return <StudentsView />;
      case 'dorms':
        return <DormsView />;
      case 'attendance':
        return <AttendanceView />;
      case 'leaves':
        return <LeavesView />;
      case 'activities':
        return <ActivitiesView />;
      case 'cleaning':
        return <CleaningView />;
      case 'discipline':
        return <DisciplineView />;
      case 'counseling':
        return <CounselingView />;
      case 'facilities':
        return <FacilitiesView />;
      case 'announcements':
        return <AnnouncementsView />;
      case 'reports':
        return <ReportsView />;
      case 'audit':
        return <AuditLogsView />;
      case 'settings':
        return <SettingsView />;
      default:
        return <DashboardView onNavigate={setActiveModule} />;
    }
  };

  return (
    <>
      <FirstLoginPasswordModal />
      <AppShell activeModule={safeModule} onNavigate={setActiveModule}>
        {renderModule()}
      </AppShell>
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ToastProvider>
        <AuthProvider>
          <SimasRouter />
        </AuthProvider>
      </ToastProvider>
    </ErrorBoundary>
  );
}
