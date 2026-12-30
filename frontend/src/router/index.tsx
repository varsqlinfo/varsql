import type { Authority } from '@/common/types/user';
import { createBrowserRouter, Navigate } from 'react-router';
import MainLayout from '@/layouts/MainLayout';
import AdminLayout from '@/pages/admin';
import AiModelsPage from '@/pages/admin/pages/AiModelsPage';
import AiPromptsPage from '@/pages/admin/pages/AiPromptsPage';
import AiProvidersPage from '@/pages/admin/pages/AiProvidersPage';
import CodesPage from '@/pages/admin/pages/CodesPage';
import ContentTemplatesPage from '@/pages/admin/pages/ContentTemplatesPage';
import DatabasesPage from '@/pages/admin/pages/DatabasesPage';
import DbManagersPage from '@/pages/admin/pages/DbManagersPage';
import DriversPage from '@/pages/admin/pages/DriversPage';
import { AppEnvPage, SystemInfoPage } from '@/pages/admin/pages/EnvPages';
import ErrorLogsPage from '@/pages/admin/pages/ErrorLogsPage';
import ManagersPage from '@/pages/admin/pages/ManagersPage';
import DbBoardPage from '@/pages/database/board';
import DbErdPage from '@/pages/database/erd';
import DbTextDiffPage from '@/pages/database/textDiff';
import NotFoundPage from '@/pages/error/NotFound';
import GuestPage from '@/pages/guest';
import JoinPage from '@/pages/join';
import LoginPage from '@/pages/login';
import ManagerLayout from '@/pages/manager';
import BoardsPage from '@/pages/manager/pages/BoardsPage';
import CodeTemplatesPage from '@/pages/manager/pages/CodeTemplatesPage';
import DbComparePage from '@/pages/manager/pages/DbComparePage';
import DbGroupsPage, { DbGroupUsersPage } from '@/pages/manager/pages/DbGroupsPage';
import GlossaryPage from '@/pages/manager/pages/GlossaryPage';
import { DataBackupPage, DdlBackupPage, SystemJobPage, TaskJobPage } from '@/pages/manager/pages/JobsPages';
import QnaMgmtPage from '@/pages/manager/pages/QnaMgmtPage';
import { ExecutingPage, SqlLogsPage, SqlStatsPage } from '@/pages/manager/pages/StatsPages';
import { MigTaskPage, SqlTaskPage } from '@/pages/manager/pages/TasksPages';
import UsersPage from '@/pages/manager/pages/UsersPage';
import LostPasswordPage from '@/pages/password/LostPasswordPage';
import ResetPasswordPage from '@/pages/password/ResetPasswordPage';
import SetupPage from '@/pages/setup';
import UserMainPage from '@/pages/user/main';
import PreferencesLayout from '@/pages/user/preferences';
import FilesPage from '@/pages/user/preferences/pages/FilesPage';
import GeneralPage from '@/pages/user/preferences/pages/GeneralPage';
import NotesPage from '@/pages/user/preferences/pages/NotesPage';
import PasswordPage from '@/pages/user/preferences/pages/PasswordPage';
import QnaPage from '@/pages/user/preferences/pages/QnaPage';
import SqlFilesPage from '@/pages/user/preferences/pages/SqlFilesPage';
import { GuestOnly, RequireAuth } from './guard';

/** DB 를 쓰는 사용자 권한(GUEST 제외) */
const USER_AUTHORITIES: Authority[] = ['ADMIN', 'MANAGER', 'USER'];

/** 화면 경로는 VITE_PUBLIC_PATH(/varsql/app/) 아래에 둔다 */
export const router = createBrowserRouter(
  [
    { path: '/', element: <Navigate to="/user" replace /> },
    { path: '/login', element: <GuestOnly><LoginPage /></GuestOnly> },
    { path: '/join', element: <GuestOnly><JoinPage /></GuestOnly> },
    { path: '/lost-password', element: <GuestOnly><LostPasswordPage /></GuestOnly> },
    // 메일 링크(UserCommonService: {siteAddr}/app/reset-password?token=)
    { path: '/reset-password', element: <GuestOnly><ResetPasswordPage /></GuestOnly> },
    // 설치 전 서버에서만 동작(로그인 확인 없음)
    { path: '/setup', element: <SetupPage /> },
    {
      element: <RequireAuth><MainLayout /></RequireAuth>,
      children: [
        {
          path: '/user',
          element: <RequireAuth authorities={USER_AUTHORITIES}><UserMainPage /></RequireAuth>,
        },
        {
          // 사용자 환경설정(기존 /user/preferences/**)
          path: '/user/preferences',
          element: <RequireAuth authorities={USER_AUTHORITIES}><PreferencesLayout /></RequireAuth>,
          children: [
            { index: true, element: <GeneralPage /> },
            { path: 'password', element: <PasswordPage /> },
            { path: 'notes', element: <NotesPage /> },
            { path: 'qna', element: <QnaPage /> },
            { path: 'sql-files', element: <SqlFilesPage /> },
            { path: 'files/import', element: <FilesPage key="import" fileType="import" /> },
            { path: 'files/export', element: <FilesPage key="export" fileType="export" /> },
          ],
        },
        {
          // 관리자(기존 /admin/**)
          path: '/admin',
          element: <RequireAuth authorities={['ADMIN']}><AdminLayout /></RequireAuth>,
          children: [
            { index: true, element: <DatabasesPage /> },
            { path: 'managers', element: <ManagersPage /> },
            { path: 'database-managers', element: <DbManagersPage /> },
            { path: 'error-logs', element: <ErrorLogsPage /> },
            { path: 'drivers', element: <DriversPage /> },
            { path: 'content-templates', element: <ContentTemplatesPage /> },
            { path: 'codes', element: <CodesPage /> },
            { path: 'ai/providers', element: <AiProvidersPage /> },
            { path: 'ai/models', element: <AiModelsPage /> },
            { path: 'ai/prompts', element: <AiPromptsPage /> },
            { path: 'env/app', element: <AppEnvPage /> },
            { path: 'env/system', element: <SystemInfoPage /> },
          ],
        },
        {
          // 매니저(기존 /manager/**). 관리자도 들어올 수 있다
          path: '/manager',
          element: <RequireAuth authorities={['ADMIN', 'MANAGER']}><ManagerLayout /></RequireAuth>,
          children: [
            { index: true, element: <UsersPage /> },
            { path: 'db-groups', element: <DbGroupsPage /> },
            { path: 'db-group-users', element: <DbGroupUsersPage /> },
            { path: 'db-compare', element: <DbComparePage /> },
            { path: 'boards', element: <BoardsPage /> },
            { path: 'glossary', element: <GlossaryPage /> },
            { path: 'code-templates', element: <CodeTemplatesPage /> },
            { path: 'qna', element: <QnaMgmtPage /> },
            { path: 'stats/sql', element: <SqlStatsPage /> },
            { path: 'stats/logs', element: <SqlLogsPage /> },
            { path: 'stats/executing', element: <ExecutingPage /> },
            { path: 'tasks/sql', element: <SqlTaskPage /> },
            { path: 'tasks/data-migration', element: <MigTaskPage /> },
            { path: 'backups/data', element: <DataBackupPage /> },
            { path: 'backups/ddl', element: <DdlBackupPage /> },
            { path: 'task-jobs', element: <TaskJobPage /> },
            { path: 'system-jobs', element: <SystemJobPage /> },
          ],
        },
        {
          // SQL 작업 화면 게시판의 새창보기(기존 게시판 iframe 의 새창보기 링크)
          path: '/database/board',
          element: <RequireAuth authorities={USER_AUTHORITIES}><DbBoardPage /></RequireAuth>,
        },
        {
          // ERD 보기의 새창보기
          path: '/database/erd',
          element: <RequireAuth authorities={USER_AUTHORITIES}><DbErdPage /></RequireAuth>,
        },
        {
          // 도구 > Text Diff 의 새 창
          path: '/database/text-diff',
          element: <RequireAuth authorities={USER_AUTHORITIES}><DbTextDiffPage /></RequireAuth>,
        },
        {
          path: '/guest',
          element: <RequireAuth authorities={['GUEST']}><GuestPage /></RequireAuth>,
        },
      ],
    },
    { path: '*', element: <NotFoundPage /> },
  ],
  { basename: import.meta.env.BASE_URL.replace(/\/+$/, '') || '/' },
);
