import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppStateProvider } from '@/state/AppStateContext';
import { AuditorScreen } from '@/screens/AuditorScreen';
import { BackProjectScreen } from '@/screens/BackProjectScreen';
import { CampaignScreen } from '@/screens/CampaignScreen';
import { ClubRecordScreen } from '@/screens/ClubRecordScreen';
import { DiscoverScreen } from '@/screens/DiscoverScreen';
import { MilestoneVoteScreen } from '@/screens/MilestoneVoteScreen';
import { SubmitMilestoneScreen } from '@/screens/SubmitMilestoneScreen';
import { UpdatesScreen } from '@/screens/UpdatesScreen';

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<DiscoverScreen />} />
      <Route path="/backed" element={<DiscoverScreen backedOnly />} />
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
