import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useToast } from '../components/ui/ToastProvider';
import { useAuth } from '../features/auth/AuthContext';
import { medrelayApi } from '../services/medrelayApi';

export function useSystemHealth() {
  return useQuery({
    queryKey: ['system', 'health'],
    queryFn: medrelayApi.getHealth,
    retry: 1,
    refetchInterval: 30_000,
  });
}

export function useDashboardSummary(facilityId?: string) {
  const { principal } = useAuth();
  return useQuery({
    queryKey: ['dashboard', 'summary', facilityId],
    queryFn: () => medrelayApi.getDashboardSummary({ facilityId }),
    enabled: Boolean(principal),
  });
}

export function useFacilities(params: {
  page?: number;
  limit?: number;
  operatingStatus?: string;
  facilityType?: string;
} = {}) {
  const { principal } = useAuth();
  return useQuery({
    queryKey: ['facilities', params],
    queryFn: () => medrelayApi.getFacilities(params),
    enabled: Boolean(principal),
  });
}

export function useMedicines(params: {
  page?: number;
  limit?: number;
  criticality?: string;
  storageRequirement?: string;
  search?: string;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
} = {}) {
  const { principal } = useAuth();
  return useQuery({
    queryKey: ['medicines', params],
    queryFn: () => medrelayApi.getMedicines(params),
    enabled: Boolean(principal),
  });
}

export function useMedicineDetail(id: string | undefined) {
  const { principal } = useAuth();
  return useQuery({
    queryKey: ['medicines', id],
    queryFn: () => medrelayApi.getMedicineById(id!),
    enabled: Boolean(principal && id),
  });
}

export function useInventoryLots(params: {
  page?: number;
  limit?: number;
  facilityId?: string;
  medicineId?: string;
  status?: string;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
} = {}) {
  const { principal } = useAuth();
  return useQuery({
    queryKey: ['inventory', params],
    queryFn: () => medrelayApi.getInventoryLots(params),
    enabled: Boolean(principal),
  });
}

export function useCreateInventoryLot() {
  const qc = useQueryClient();
  const { pushToast } = useToast();
  return useMutation({
    mutationFn: medrelayApi.createInventoryLot,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['inventory'] });
      void qc.invalidateQueries({ queryKey: ['forecasts'] });
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
      pushToast({ title: 'Inventory lot recorded', variant: 'success' });
    },
    onError: (err) => {
      pushToast({
        title: 'Failed to create inventory lot',
        description: err instanceof Error ? err.message : 'Unknown error',
        variant: 'error',
      });
    },
  });
}

export function useUpdateInventoryLot() {
  const qc = useQueryClient();
  const { pushToast } = useToast();
  return useMutation({
    mutationFn: ({
      id,
      body,
    }: {
      id: string;
      body: {
        currentQuantity?: number;
        reservedQuantity?: number;
        quarantinedQuantity?: number;
        status?: string;
      };
    }) => medrelayApi.updateInventoryLot(id, body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['inventory'] });
      void qc.invalidateQueries({ queryKey: ['forecasts'] });
      void qc.invalidateQueries({ queryKey: ['expiry'] });
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
      pushToast({ title: 'Inventory lot updated', variant: 'success' });
    },
    onError: (err) => {
      pushToast({
        title: 'Failed to update inventory lot',
        description: err instanceof Error ? err.message : 'Unknown error',
        variant: 'error',
      });
    },
  });
}

export function useForecasts(params: { facilityId?: string; medicineId?: string } = {}) {
  const { principal } = useAuth();
  return useQuery({
    queryKey: ['forecasts', params],
    queryFn: () => medrelayApi.getForecasts(params),
    enabled: Boolean(principal),
  });
}

export function useRunForecasts() {
  const qc = useQueryClient();
  const { pushToast } = useToast();
  return useMutation({
    mutationFn: medrelayApi.runForecasts,
    onSuccess: (data) => {
      void qc.invalidateQueries({ queryKey: ['forecasts'] });
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
      pushToast({
        title: 'Forecast snapshots updated',
        description: `${data.snapshotCount} facility-medicine pairs evaluated`,
        variant: 'success',
      });
    },
    onError: (err) => {
      pushToast({
        title: 'Forecast execution failed',
        description: err instanceof Error ? err.message : 'Unknown error',
        variant: 'error',
      });
    },
  });
}

export function useExpiryAnalysis(params: { facilityId?: string; medicineId?: string } = {}) {
  const { principal } = useAuth();
  return useQuery({
    queryKey: ['expiry', params],
    queryFn: () => medrelayApi.getExpiryAnalysis(params),
    enabled: Boolean(principal),
  });
}

export function useRedistributionCandidates(params: { facilityId?: string; medicineId?: string } = {}) {
  const { principal } = useAuth();
  return useQuery({
    queryKey: ['redistribution', params],
    queryFn: () => medrelayApi.getRedistributionCandidates(params),
    enabled: Boolean(principal),
  });
}

export function useCreateTransferProposal() {
  const qc = useQueryClient();
  const { pushToast } = useToast();
  return useMutation({
    mutationFn: medrelayApi.createTransferProposal,
    onSuccess: (data) => {
      void qc.invalidateQueries({ queryKey: ['transfers'] });
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
      pushToast({
        title: 'Transfer proposal created',
        description: `Status: ${data.status.replace('_', ' ')}`,
        variant: 'success',
      });
    },
    onError: (err) => {
      pushToast({
        title: 'Failed to create transfer proposal',
        description: err instanceof Error ? err.message : 'Unknown error',
        variant: 'error',
      });
    },
  });
}

export function useTransferProposals(params: {
  page?: number;
  limit?: number;
  status?: string;
  facilityId?: string;
} = {}) {
  const { principal } = useAuth();
  return useQuery({
    queryKey: ['transfers', params],
    queryFn: () => medrelayApi.getTransferProposals(params),
    enabled: Boolean(principal),
  });
}

export function useTransitionTransfer() {
  const qc = useQueryClient();
  const { pushToast } = useToast();
  return useMutation({
    mutationFn: ({
      id,
      action,
      reason,
    }: {
      id: string;
      action: 'submit' | 'approve' | 'reject' | 'fulfill' | 'cancel';
      reason?: string;
    }) => medrelayApi.transitionTransferProposal(id, action, reason),
    onSuccess: (data) => {
      void qc.invalidateQueries({ queryKey: ['transfers'] });
      void qc.invalidateQueries({ queryKey: ['inventory'] });
      void qc.invalidateQueries({ queryKey: ['forecasts'] });
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
      void qc.invalidateQueries({ queryKey: ['audit'] });
      pushToast({
        title: `Transfer ${data.status.replace('_', ' ')}`,
        variant: 'success',
      });
    },
    onError: (err) => {
      pushToast({
        title: 'Transfer transition failed',
        description: err instanceof Error ? err.message : 'Unknown error',
        variant: 'error',
      });
    },
  });
}

export function useProcurementRecommendations(params: { facilityId?: string; medicineId?: string } = {}) {
  const { principal } = useAuth();
  return useQuery({
    queryKey: ['procurement', 'recommendations', params],
    queryFn: () => medrelayApi.getProcurementRecommendations(params),
    enabled: Boolean(principal),
  });
}

export function useProcurementProposals() {
  const { principal } = useAuth();
  return useQuery({
    queryKey: ['procurement', 'proposals'],
    queryFn: medrelayApi.getProcurementProposals,
    enabled: Boolean(principal),
  });
}

export function useGenerateProcurementProposals() {
  const qc = useQueryClient();
  const { pushToast } = useToast();
  return useMutation({
    mutationFn: medrelayApi.generateProcurementProposals,
    onSuccess: (data) => {
      void qc.invalidateQueries({ queryKey: ['procurement'] });
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
      pushToast({
        title: 'Procurement proposals generated',
        description: `${data.createdCount} proposal(s) queued for review`,
        variant: 'success',
      });
    },
    onError: (err) => {
      pushToast({
        title: 'Failed to generate procurement proposals',
        description: err instanceof Error ? err.message : 'Unknown error',
        variant: 'error',
      });
    },
  });
}

export function useUpdateProcurementProposalStatus() {
  const qc = useQueryClient();
  const { pushToast } = useToast();
  return useMutation({
    mutationFn: ({
      id,
      status,
      reason,
    }: {
      id: string;
      status: 'approved' | 'rejected' | 'ordered' | 'fulfilled';
      reason?: string;
    }) => medrelayApi.updateProcurementProposalStatus(id, status, reason),
    onSuccess: (data) => {
      void qc.invalidateQueries({ queryKey: ['procurement'] });
      void qc.invalidateQueries({ queryKey: ['audit'] });
      pushToast({
        title: `Procurement proposal ${data.status}`,
        variant: 'success',
      });
    },
    onError: (err) => {
      pushToast({
        title: 'Failed to update procurement proposal',
        description: err instanceof Error ? err.message : 'Unknown error',
        variant: 'error',
      });
    },
  });
}

export function useDecisions(params: { facilityId?: string; medicineId?: string } = {}) {
  const { principal } = useAuth();
  return useQuery({
    queryKey: ['decisions', params],
    queryFn: () => medrelayApi.getDecisions(params),
    enabled: Boolean(principal),
  });
}

export function useGenerateAIBrief() {
  const { pushToast } = useToast();
  return useMutation({
    mutationFn: medrelayApi.generateAIBrief,
    onError: (err) => {
      pushToast({
        title: 'Gemini brief generation failed',
        description: err instanceof Error ? err.message : 'Unknown error',
        variant: 'error',
      });
    },
  });
}

export function useAuditEvents(params: {
  page?: number;
  limit?: number;
  resourceType?: string;
  facilityId?: string;
} = {}) {
  const { principal } = useAuth();
  return useQuery({
    queryKey: ['audit', params],
    queryFn: () => medrelayApi.getAuditEvents(params),
    enabled: Boolean(principal),
  });
}

export function useIntegrationDiagnostics() {
  const { principal } = useAuth();
  return useQuery({
    queryKey: ['integrations', 'status'],
    queryFn: medrelayApi.getIntegrationDiagnostics,
    enabled: Boolean(principal),
    refetchInterval: 30_000,
  });
}

export function useTrafficIncidents(
  bbox: { topLat: number; topLng: number; bottomLat: number; bottomLng: number } | null
) {
  const { principal } = useAuth();
  return useQuery({
    queryKey: ['integrations', 'traffic', bbox],
    queryFn: () => medrelayApi.getTrafficIncidents(bbox!),
    enabled: Boolean(principal && bbox),
    staleTime: 5 * 60_000,
  });
}

export function useUsers() {
  const { principal } = useAuth();
  return useQuery({
    queryKey: ['users'],
    queryFn: medrelayApi.getUsers,
    enabled: Boolean(principal),
  });
}

export function useUpdateUser() {
  const qc = useQueryClient();
  const { pushToast } = useToast();
  return useMutation({
    mutationFn: ({
      id,
      body,
    }: {
      id: string;
      body: { role?: string; status?: string; facilityIds?: string[] };
    }) => medrelayApi.updateUser(id, body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['users'] });
      void qc.invalidateQueries({ queryKey: ['audit'] });
      pushToast({ title: 'User account updated', variant: 'success' });
    },
    onError: (err) => {
      pushToast({
        title: 'User update failed',
        description: err instanceof Error ? err.message : 'Error',
        variant: 'error',
      });
    },
  });
}
