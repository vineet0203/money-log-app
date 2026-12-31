import { useQuery, useMutation, useQueryClient, useInfiniteQuery } from '@tanstack/react-query';
import type * as ImagePicker from 'expo-image-picker';
import apiClient from './client';
import { prepareImageFormDataFile } from '../utils/media';

export interface ReceiptLineItem {
  name: string;
  qty: number;
  price: number;
}

export interface ReceiptItem {
  id: number;
  userId: number;
  transactionId: number | null;
  folderDate: string;
  receiptDate: string;
  receiptTime?: string | null;
  fileUrl: string | null;
  fileName: string;
  isPdf: boolean;
  merchantName: string;
  amount: number;
  type: 'expense' | 'income';
  categoryId: number | null;
  categoryName: string;
  categoryColor: string;
  paymentMethod: string | null;
  taxAmount: number | null;
  lineItems: ReceiptLineItem[];
  notes: string | null;
  status: 'pending_review' | 'processed' | 'duplicate_flagged' | 'failed';
  duplicateOfTransactionId: number | null;
  createdAt: string;
}

export interface ReceiptFolderSummary {
  date: string;
  count: number;
  total: number;
}

export interface ReceiptPaginationMeta {
  currentPage: number;
  totalPages: number;
  totalItems: number;
  itemsPerPage: number;
  hasNextPage: boolean;
}

export interface ReceiptsOverviewResponse {
  stats: {
    monthlyTotal: number;
    totalCount: number;
    folderCount: number;
    duplicateCount?: number;
  };
  recent: ReceiptItem[];
  duplicates?: ReceiptItem[];
}

export interface ReceiptFoldersResponse {
  data: ReceiptFolderSummary[];
  pagination: ReceiptPaginationMeta;
}

export interface FolderReceiptsResponse {
  date: string;
  data: ReceiptItem[];
  pagination: ReceiptPaginationMeta;
}

export interface ScanReceiptResponse {
  receipt: ReceiptItem;
  extracted: {
    merchantName: string;
    amount: number;
    receiptDate: string;
    receiptTime?: string | null;
    type: 'expense' | 'income';
    matchedCategoryId: number | null;
    suggestedNewCategory: {
      name: string;
      type: 'expense' | 'income';
      color: string;
    } | null;
    paymentMethod: string | null;
    taxAmount: number | null;
    lineItems: ReceiptLineItem[];
    notes: string | null;
  };
  isDuplicate: boolean;
  duplicateReason: string | null;
  matchedTransaction: {
    id: number;
    title: string;
    amount: number;
    date: string;
    type: 'expense' | 'income';
  } | null;
}

export const useReceiptsOverview = () => {
  return useQuery<ReceiptsOverviewResponse>({
    queryKey: ['receiptsOverview'],
    queryFn: async () => {
      const { data } = await apiClient.get<ReceiptsOverviewResponse>('receipts/overview');
      return data;
    },
  });
};

export const usePaymentMethods = () => {
  return useQuery<string[]>({
    queryKey: ['paymentMethods'],
    queryFn: async () => {
      const { data } = await apiClient.get<{ success?: boolean; data?: string[] }>(
        'transactions/payment-methods'
      );
      return Array.isArray(data?.data) ? data.data : [];
    },
    staleTime: 1000 * 60 * 30,
  });
};

export const useReceiptFoldersInfinite = (
  limit: number = 24,
  search: string = '',
  datePreset: 'all' | 'today' | '7d' | '30d' | 'custom' = 'all',
  date: string = ''
) => {
  return useInfiniteQuery<ReceiptFoldersResponse>({
    queryKey: ['receiptFoldersInfinite', limit, search, datePreset, date],
    initialPageParam: 1,
    queryFn: async ({ pageParam = 1 }) => {
      const { data } = await apiClient.get<ReceiptFoldersResponse>('receipts/folders', {
        params: {
          page: pageParam,
          limit,
          datePreset,
          ...(date ? { date } : {}),
          ...(search.trim() ? { search: search.trim() } : {}),
        },
      });
      return data;
    },
    getNextPageParam: (lastPage) =>
      lastPage.pagination?.hasNextPage ? lastPage.pagination.currentPage + 1 : undefined,
  });
};

export const useFolderReceiptsInfinite = (
  folderDate: string | null,
  limit: number = 20,
  search: string = ''
) => {
  return useInfiniteQuery<FolderReceiptsResponse>({
    queryKey: ['folderReceiptsInfinite', folderDate, limit, search],
    enabled: Boolean(folderDate),
    initialPageParam: 1,
    queryFn: async ({ pageParam = 1 }) => {
      const { data } = await apiClient.get<FolderReceiptsResponse>(
        `receipts/folders/${folderDate}`,
        {
          params: {
            page: pageParam,
            limit,
            ...(search.trim() ? { search: search.trim() } : {}),
          },
        }
      );
      return data;
    },
    getNextPageParam: (lastPage) =>
      lastPage.pagination?.hasNextPage ? lastPage.pagination.currentPage + 1 : undefined,
  });
};

export const useScanReceipt = () => {
  return useMutation<ScanReceiptResponse, any, ImagePicker.ImagePickerAsset>({
    mutationFn: async (asset) => {
      const formData = new FormData();
      const filePart = prepareImageFormDataFile(asset, `receipt_${Date.now()}`);
      formData.append('receipt', filePart as any);
      const { data } = await apiClient.post<ScanReceiptResponse>('receipts/scan', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      return data;
    },
  });
};

export const useConfirmReceipt = () => {
  const queryClient = useQueryClient();
  return useMutation<
    { message: string; receipt: ReceiptItem; transactionId: number; createdCategory: any },
    any,
    {
      id: number;
      merchantName: string;
      amount: number;
      receiptDate: string;
      receiptTime?: string | null;
      type: 'expense' | 'income';
      categoryId?: number | null;
      createCategory?: boolean;
      newCategoryName?: string;
      newCategoryColor?: string;
      paymentMethod?: string | null;
      notes?: string | null;
    }
  >({
    mutationFn: async ({ id, ...payload }) => {
      const { data } = await apiClient.post(`receipts/${id}/confirm`, payload);
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['receiptsOverview'] });
      queryClient.invalidateQueries({ queryKey: ['receiptFoldersInfinite'] });
      queryClient.invalidateQueries({ queryKey: ['folderReceiptsInfinite'] });
      queryClient.invalidateQueries({ queryKey: ['transactions'] });
      queryClient.invalidateQueries({ queryKey: ['transactionStats'] });
      queryClient.invalidateQueries({ queryKey: ['categories'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['reports'] });
    },
  });
};

export const useDeleteReceipt = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (
      payload: number | { id: number; deleteTransaction?: boolean }
    ) => {
      const id = typeof payload === 'number' ? payload : payload.id;
      const deleteTransaction =
        typeof payload === 'object' && payload.deleteTransaction ? 'true' : 'false';
      const { data } = await apiClient.delete(
        `receipts/${id}?deleteTransaction=${deleteTransaction}`
      );
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['receiptsOverview'] });
      queryClient.invalidateQueries({ queryKey: ['receiptFoldersInfinite'] });
      queryClient.invalidateQueries({ queryKey: ['folderReceiptsInfinite'] });
      queryClient.invalidateQueries({ queryKey: ['transactions'] });
    },
  });
};

export const useDeleteReceiptFolder = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (
      payload: string | { date: string; deleteTransaction?: boolean }
    ) => {
      const date = typeof payload === 'string' ? payload : payload.date;
      const deleteTransaction =
        typeof payload === 'object' && payload.deleteTransaction ? 'true' : 'false';
      const { data } = await apiClient.delete(
        `receipts/folders/${date}?deleteTransaction=${deleteTransaction}`
      );
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['receiptsOverview'] });
      queryClient.invalidateQueries({ queryKey: ['receiptFoldersInfinite'] });
      queryClient.invalidateQueries({ queryKey: ['folderReceiptsInfinite'] });
      queryClient.invalidateQueries({ queryKey: ['transactions'] });
    },
  });
};
