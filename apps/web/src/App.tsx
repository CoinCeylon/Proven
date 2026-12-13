import { useEffect, useRef, type ReactNode } from 'react';
import { BrowserRouter, Route, Routes, useLocation, useNavigationType } from 'react-router-dom';
import { RouteMessage } from '@/components/RouteMessage';
import { SignInDialog } from '@/components/SignInDialog';
import type { UserRole } from '@/data/types';
import { AdminActivityScreen } from '@/screens/admin/AdminActivityScreen';
import { AdminOverviewScreen } from '@/screens/admin/AdminOverviewScreen';
import { AdminPeopleScreen } from '@/screens/admin/AdminPeopleScreen';
import { AdvisorsScreen } from '@/screens/AdvisorsScreen';
import { ApprovalsScreen } from '@/screens/ApprovalsScreen';
import { AuditorScreen } from '@/screens/AuditorScreen';
import { BackProjectScreen } from '@/screens/BackProjectScreen';
import { CampaignScreen } from '@/screens/CampaignScreen';
import { ClubRecordScreen } from '@/screens/ClubRecordScreen';
import { CreateCampaignScreen } from '@/screens/CreateCampaignScreen';
import { DashboardScreen } from '@/screens/DashboardScreen';
import { DiscoverScreen } from '@/screens/DiscoverScreen';
import { MilestoneVoteScreen } from '@/screens/MilestoneVoteScreen';
import { ProfileScreen } from '@/screens/ProfileScreen';
import { SubmitMilestoneScreen } from '@/screens/SubmitMilestoneScreen';
import { UpdatesScreen } from '@/screens/UpdatesScreen';
import { VotesScreen } from '@/screens/VotesScreen';
import { AppStateProvider } from '@/state/AppStateContext';
import { useAppState } from '@/state/useAppState';

function RoleRoute({ roles, children }: { roles: UserRole[]; children: ReactNode }) {
  const { currentUser, openSignIn } = useAppState();

  if (currentUser && roles.includes(currentUser.role)) return children;

  return (
    <RouteMessage
      title="This page requires a different role"
      message={
        currentUser
          ? 'Your wallet account does not have access to this page.'
          : 'Sign in with a wallet that has access to this page.'
      }
      action={{ label: currentUser ? 'Switch wallet' : 'Sign in', onClick: openSignIn }}
    />
  );
}

export function AppRoutes() {
  const { pathname } = useLocation();
  const navigation = useNavigationType();
  const previousPath = useRef(pathname);

  useEffect(() => {
    if (previousPath.current === pathname) return;
    previousPath.current = pathname;

    const main = document.getElementById('main-content');
    main?.focus({ preventScroll: true });
    if (navigation !== 'POP') main?.scrollIntoView?.({ block: 'start' });
  }, [navigation, pathname]);

  return (
    <>
    <SignInDialog />
    <Routes>
      <Route path="/" element={<DiscoverScreen />} />
      <Route path="/backed" element={<DiscoverScreen backedOnly />} />
      <Route path="/dashboard" element={<DashboardScreen />} />
      <Route path="/profile" element={<ProfileScreen />} />
      <Route
        path="/campaigns/new"
        element={
          <RoleRoute roles={['officer']}>
            <CreateCampaignScreen />
          </RoleRoute>
        }
      />
      <Route path="/campaigns/:id" element={<CampaignScreen />} />
      <Route path="/campaigns/:id/back" element={<BackProjectScreen />} />
      <Route
        path="/campaigns/:id/milestones/:milestoneId/vote"
        element={<MilestoneVoteScreen />}
      />
      <Route path="/votes" element={<VotesScreen />} />
      <Route path="/updates" element={<UpdatesScreen />} />
      <Route path="/clubs/:clubId" element={<ClubRecordScreen />} />
      <Route
        path="/campaigns/:id/milestones/:milestoneId/submit"
        element={
          <RoleRoute roles={['officer']}>
            <SubmitMilestoneScreen />
          </RoleRoute>
        }
      />
      <Route
        path="/approvals"
        element={
          <RoleRoute roles={['advisor']}>
            <ApprovalsScreen />
          </RoleRoute>
        }
      />
      <Route path="/advisors" element={<AdvisorsScreen />} />
      <Route
        path="/admin"
        element={
          <RoleRoute roles={['admin']}>
            <AdminOverviewScreen />
          </RoleRoute>
        }
      />
      <Route
        path="/admin/people"
        element={
          <RoleRoute roles={['admin']}>
            <AdminPeopleScreen />
          </RoleRoute>
        }
      />
      <Route
        path="/admin/activity"
        element={
          <RoleRoute roles={['admin']}>
            <AdminActivityScreen />
          </RoleRoute>
        }
      />
      <Route
        path="/auditor"
        element={
          <RoleRoute roles={['auditor', 'advisor']}>
            <AuditorScreen />
          </RoleRoute>
        }
      />
      <Route
        path="*"
        element={<RouteMessage title="Page unavailable" message="This address does not match a page in Proven." />}
      />
    </Routes>
    </>
  );
}

export function App() {
  return (
    <AppStateProvider>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </AppStateProvider>
  );
}
export default App;
