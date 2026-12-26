import { useQueryClient } from "@tanstack/react-query";
import {
  getListAnalysesQueryKey,
  useCreateAnalysis,
  useDeleteAnalysis,
  useGetAnalysisDashboard,
  useGetAnalysisStatus,
  useListAnalyses,
} from "@chat-analyzer/api-contracts";

export interface ServerProps {
  analysisId: string | null;
  setAnalysisId: (id: string | null) => void;
}

export const HISTORY_LIMIT = 200;

export function useAnalysesScreen({ analysisId, setAnalysisId }: ServerProps) {
  const queryClient = useQueryClient();
  const refreshList = () => queryClient.invalidateQueries({ queryKey: getListAnalysesQueryKey() });
  const list = useListAnalyses(
    { limit: HISTORY_LIMIT },
    {
      query: {
        enabled: !analysisId,
        networkMode: "always",
        retry: false,
        gcTime: 0,
        refetchInterval: ({ state }) =>
          !state.error &&
          state.data?.items?.some((item) => item.status === "running" || item.status === "queued")
            ? 4000
            : false,
      },
    },
  );

  // Do not send arbitrary URL parameters to the API, or assume a shared report
  // must belong to the first page of recent uploads.
  const id = analysisId && /^[a-f0-9]{32}$/.test(analysisId) ? analysisId : "";
  const status = useGetAnalysisStatus(id, {
    query: {
      enabled: !!id,
      networkMode: "always",
      retry: false,
      gcTime: 0,
      refetchInterval: ({ state }) =>
        state.error || ["done", "failed"].includes(state.data?.status ?? "") ? false : 1500,
    },
  });
  const dashboard = useGetAnalysisDashboard(id, {
    query: {
      enabled: !!id && status.data?.status === "done" && !status.error,
      networkMode: "always",
      retry: false,
      staleTime: Infinity,
      gcTime: 0,
    },
  });

  const create = useCreateAnalysis({ mutation: { networkMode: "always", gcTime: 0 } });
  const remove = useDeleteAnalysis({
    mutation: { networkMode: "always", onSuccess: refreshList, gcTime: 0 },
  });
  const start = (file: File, timezone: string) => {
    create.mutate(
      { data: { file, timezone } },
      {
        // The observer goes away if the user leaves the server workspace.
        onSuccess: (result) => {
          create.reset();
          setAnalysisId(result.analysis_id);
        },
      },
    );
  };
  return { id, list, status, dashboard, create, remove, start };
}
