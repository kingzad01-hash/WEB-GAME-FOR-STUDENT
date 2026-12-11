import { useState } from 'react';
import {
  BookOpen,
  CalendarCheck,
  History,
  LayoutDashboard,
  Sparkles,
  Swords,
  Trophy,
  Users,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { AdminBattleRoomsTab } from '../components/admin/AdminBattleRoomsTab';
import { AdminBoardModerationTab } from '../components/admin/AdminBoardModerationTab';
import { AdminClassTab } from '../components/admin/AdminClassTab';
import { AdminDailyRecapTab } from '../components/admin/AdminDailyRecapTab';
import { AdminDashboardTab } from '../components/admin/AdminDashboardTab';
import { AdminLogsAndTeamTab } from '../components/admin/AdminLogsAndTeamTab';
import { AdminStudentsTab } from '../components/admin/AdminStudentsTab';
import { useAuth } from '../context/AuthContext';
import { useAdmin } from '../hooks/useAdmin';
import { clampStep } from '../lib/progression';

type AdminTabId =
  | 'dashboard'
  | 'kelas'
  | 'siswa'
  | 'rekap'
  | 'papan'
  | 'battle'
  | 'log';

const ADMIN_TABS: Array<{
  id: AdminTabId;
  label: string;
  shortLabel: string;
  icon: typeof LayoutDashboard;
}> = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    shortLabel: 'Ringkas',
    icon: LayoutDashboard,
  },
  {
    id: 'kelas',
    label: 'Kelas & Info',
    shortLabel: 'Kelas',
    icon: BookOpen,
  },
  {
    id: 'siswa',
    label: 'Siswa',
    shortLabel: 'Siswa',
    icon: Users,
  },
  {
    id: 'rekap',
    label: 'Rekap Harian',
    shortLabel: 'Rekap',
    icon: CalendarCheck,
  },
  {
    id: 'papan',
    label: 'Moderasi Papan',
    shortLabel: 'Papan',
    icon: Trophy,
  },
  {
    id: 'battle',
    label: 'Battle',
    shortLabel: 'Battle',
    icon: Swords,
  },
  {
    id: 'log',
    label: 'Tim & Log',
    shortLabel: 'Log',
    icon: History,
  },
];

export function AdminPage() {
  const { firebaseUser, classConfig, announcementConfig } = useAuth();
  const { isOwner, role } = useAdmin();
  const [activeTab, setActiveTab] = useState<AdminTabId>('dashboard');

  const classStep = clampStep(classConfig.currentStep, 2);

  return (
    <div className="space-y-5">
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-[#43684B]">
            Ruang Pengajar · Peran {role === 'owner' ? 'Owner' : 'Pengajar'}
          </p>
          <h1 className="text-2xl sm:text-3xl font-semibold text-[#2E3A40]">
            Panel Admin
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <p className="text-xs text-[#5A6A72] tabular-nums">
            STEP kelas aktif: STEP {classStep}
          </p>
          <Link
            to="/admin/studio"
            className="min-h-[40px] px-4 rounded-2xl bg-[#43684B] hover:bg-[#36553D] text-[#FBF7EE] text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Studio Konten</span>
          </Link>
        </div>
      </header>

      {/* Navigasi Tab Desktop */}
      <nav
        aria-label="Tab panel admin"
        className="hidden md:flex flex-wrap items-center gap-1.5 border-b border-[#2E3A40]/12 pb-3"
      >
        {ADMIN_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`min-h-[42px] px-3.5 rounded-2xl text-xs font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer ${
                active
                  ? 'bg-[#43684B] text-[#FBF7EE]'
                  : 'bg-[#F6EFE0]/80 text-[#5A6A72] hover:text-[#2E3A40] border border-[#2E3A40]/10'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Konten Tab Aktif */}
      <div className="pb-4">
        {activeTab === 'dashboard' && (
          <AdminDashboardTab classStep={classStep} />
        )}
        {activeTab === 'kelas' && (
          <AdminClassTab
            classStep={classStep}
            announcementConfig={announcementConfig}
          />
        )}
        {activeTab === 'siswa' && <AdminStudentsTab classStep={classStep} />}
        {activeTab === 'rekap' && (
          <AdminDailyRecapTab classStep={classStep} />
        )}
        {activeTab === 'papan' && <AdminBoardModerationTab />}
        {activeTab === 'battle' && <AdminBattleRoomsTab />}
        {activeTab === 'log' && (
          <AdminLogsAndTeamTab
            currentUid={firebaseUser?.uid || ''}
            isOwner={isOwner}
            classStep={classStep}
          />
        )}
      </div>

      {/* Tab Bawah Mobile-First (menggantikan navigasi bawah AppShell pada rute /admin) */}
      <nav
        aria-label="Navigasi bawah admin"
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 h-[60px] bg-[#FBF7EE]/96 backdrop-blur-md border-t border-[#2E3A40]/12 grid grid-cols-7 items-center px-1"
      >
        {ADMIN_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              aria-current={active ? 'page' : undefined}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-xl transition-colors cursor-pointer ${
                active
                  ? 'text-[#43684B] font-semibold'
                  : 'text-[#5A6A72] hover:text-[#2E3A40]'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span className="text-[10px] leading-none truncate max-w-full px-0.5">
                {tab.shortLabel}
              </span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
