import { Suspense, lazy } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { PulseLoader } from './components/ui/PulseLoader';
import { ToastProvider } from './components/ui/ToastProvider';
import { AuthProvider, useAuth } from './features/auth/AuthContext';
import { AppLayout } from './layouts/AppLayout';

const LandingAuthPage = lazy(() =>
  import('./pages/LandingAuthPage').then((m) => ({ default: m.LandingAuthPage }))
);

const CommandCenterPage = lazy(() =>
  import('./pages/CommandCenterPage').then((m) => ({ default: m.CommandCenterPage }))
);
const FacilityNetworkPage = lazy(() =>
  import('./pages/FacilityNetworkPage').then((m) => ({ default: m.FacilityNetworkPage }))
);
const FacilityDetailPage = lazy(() =>
  import('./pages/FacilityDetailPage').then((m) => ({ default: m.FacilityDetailPage }))
);
const MedicineInventoryPage = lazy(() =>
  import('./pages/MedicineInventoryPage').then((m) => ({ default: m.MedicineInventoryPage }))
);
const MedicineDetailPage = lazy(() =>
  import('./pages/MedicineDetailPage').then((m) => ({ default: m.MedicineDetailPage }))
);
const StockoutIntelligencePage = lazy(() =>
  import('./pages/StockoutIntelligencePage').then((m) => ({ default: m.StockoutIntelligencePage }))
);
const ExpiryIntelligencePage = lazy(() =>
  import('./pages/ExpiryIntelligencePage').then((m) => ({ default: m.ExpiryIntelligencePage }))
);
const SmartRedistributionPage = lazy(() =>
  import('./pages/SmartRedistributionPage').then((m) => ({ default: m.SmartRedistributionPage }))
);
const ProcurementIntelligencePage = lazy(() =>
  import('./pages/ProcurementIntelligencePage').then((m) => ({
    default: m.ProcurementIntelligencePage,
  }))
);
const AIDecisionCenterPage = lazy(() =>
  import('./pages/AIDecisionCenterPage').then((m) => ({ default: m.AIDecisionCenterPage }))
);
const ApprovalWorkspacePage = lazy(() =>
  import('./pages/ApprovalWorkspacePage').then((m) => ({ default: m.ApprovalWorkspacePage }))
);
const SystemIntegrationsPage = lazy(() =>
  import('./pages/SystemIntegrationsPage').then((m) => ({ default: m.SystemIntegrationsPage }))
);
const ReportsAnalyticsPage = lazy(() =>
  import('./pages/ReportsAnalyticsPage').then((m) => ({ default: m.ReportsAnalyticsPage }))
);
const UserManagementPage = lazy(() =>
  import('./pages/UserManagementPage').then((m) => ({ default: m.UserManagementPage }))
);
const AuditLogsPage = lazy(() =>
  import('./pages/AuditLogsPage').then((m) => ({ default: m.AuditLogsPage }))
);
const SettingsPage = lazy(() =>
  import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage }))
);
const AcceptInvitationPage = lazy(() =>
  import('./pages/AuthPages').then((m) => ({ default: m.AcceptInvitationPage }))
);
const ForgotPasswordPage = lazy(() =>
  import('./pages/AuthPages').then((m) => ({ default: m.ForgotPasswordPage }))
);
const ResetPasswordPage = lazy(() =>
  import('./pages/AuthPages').then((m) => ({ default: m.ResetPasswordPage }))
);
const ProfileSessionsPage = lazy(() =>
  import('./pages/AuthPages').then((m) => ({ default: m.ProfileSessionsPage }))
);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15_000,
      refetchOnWindowFocus: false,
    },
  },
});

function AppRoutes() {
  const { principal, loading } = useAuth();

  if (loading) {
    return <PulseLoader fullScreen label="Verifying MedRelay session…" />;
  }

  if (!principal) {
    return (
      <Suspense fallback={<PulseLoader fullScreen />}>
        <Routes>
          <Route path="/" element={<LandingAuthPage />} />
          <Route path="/accept-invitation" element={<AcceptInvitationPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    );
  }

  return (
    <Suspense fallback={<PulseLoader />}>
      <Routes>
        <Route element={<AppLayout />}>
          <Route path="/" element={<CommandCenterPage />} />
          <Route path="/facilities" element={<FacilityNetworkPage />} />
          <Route path="/facilities/:id" element={<FacilityDetailPage />} />
          <Route path="/inventory" element={<MedicineInventoryPage />} />
          <Route path="/inventory/medicine/:id" element={<MedicineDetailPage />} />
          <Route path="/stockout-intelligence" element={<StockoutIntelligencePage />} />
          <Route path="/expiry-intelligence" element={<ExpiryIntelligencePage />} />
          <Route path="/redistribution" element={<SmartRedistributionPage />} />
          <Route path="/procurement" element={<ProcurementIntelligencePage />} />
          <Route path="/ai-decisions" element={<AIDecisionCenterPage />} />
          <Route path="/reports" element={<ReportsAnalyticsPage />} />
          <Route path="/approvals" element={<ApprovalWorkspacePage />} />
          <Route path="/users" element={<UserManagementPage />} />
          <Route path="/audit-logs" element={<AuditLogsPage />} />
          <Route path="/integrations" element={<SystemIntegrationsPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/profile" element={<ProfileSessionsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </Suspense>
  );
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <AuthProvider>
          <BrowserRouter>
            <AppRoutes />
          </BrowserRouter>
        </AuthProvider>
      </ToastProvider>
    </QueryClientProvider>
  );
}

export default App;
