import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppStateProvider } from '@/state/AppStateContext';
import { AuditorScreen } from '@/screens/AuditorScreen';
import { BackProjectScreen } from '@/screens/BackProjectScreen';
import { CampaignScreen } from '@/screens/CampaignScreen';
import { ClubRecordScreen } from '@/screens/ClubRecordScreen';
import { CreateCampaignScreen } from '@/screens/CreateCampaignScreen';
import { DashboardScreen } from '@/screens/DashboardScreen';
import { DiscoverScreen } from '@/screens/DiscoverScreen';
import { MilestoneVoteScreen } from '@/screens/MilestoneVoteScreen';
import { ProfileScreen } from '@/screens/ProfileScreen';
import { SignInScreen } from '@/screens/SignInScreen';
import { SubmitMilestoneScreen } from '@/screens/SubmitMilestoneScreen';
import { UpdatesScreen } from '@/screens/UpdatesScreen';

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<DiscoverScreen />} />
      <Route path="/backed" element={<DiscoverScreen backedOnly />} />
      <Route path="/dashboard" element={<DashboardScreen />} />
      <Route path="/profile" element={<ProfileScreen />} />
      <Route path="/signin" element={<SignInScreen />} />
      <Route path="/campaigns/new" element={<CreateCampaignScreen />} />
      <Route path="/campaigns/:id" element={<CampaignScreen />} />
      <Route path="/campaigns/:id/back" element={<BackProjectScreen />} />
      <Route
        path="/campaigns/:id/milestones/:milestoneId/vote"
        element={<MilestoneVoteScreen />}
      />
      <Route path="/votes" element={<MilestoneVoteScreen />} />
      <Route path="/updates" element={<UpdatesScreen />} />
      <Route path="/clubs/:clubId" element={<ClubRecordScreen />} />
      <Route
        path="/campaigns/:id/milestones/:milestoneId/submit"
        element={<SubmitMilestoneScreen />}
      />
      <Route path="/auditor" element={<AuditorScreen />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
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
