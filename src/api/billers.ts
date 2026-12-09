import { useQuery, useMutation, useQueryClient, useInfiniteQuery } from '@tanstack/react-query';
import type * as ImagePicker from 'expo-image-picker';
import apiClient from './client';
import { prepareImageFormDataFile } from '../utils/media';

export interface BillerData {
  id: number;
  user_id: number;
  category_id: number;
  category_name: string | null;
  category_icon: string | null;
  category_color: string | null;
  name: string;
  amount: number;
  account_number: string | null;
  phone_number: string | null;
  email: string | null;
  due_date?: string | null;
  last_paid_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface GetBillersResponse {
  data: BillerData[];
  pagination: {
    currentPage: number;
    totalPages: number;
    totalItems: number;
    itemsPerPage: number;
  };
}

export interface BillerTransaction {
  id: number;
  title: string;
  subtitle: string | null;
  amount: number;
  type: 'expense' | 'income';
  date: string;
  description: string | null;
  receipt_url?: string | null;
  created_at: string;
  category_name: string | null;
  category_icon: string | null;
  category_color: string | null;
}

export interface BillerDetailsResponse {
  biller: BillerData;
  stats: {
    totalPaid: number;
    paymentCount: number;
    lastPaidDate: string | null;
  };
  transactions: BillerTransaction[];
}

export const useBillers = (
  page: number = 1,
  limit: number = 25,
  search: string = '',
  categoryId: string | number = 'all'
) => {
  return useQuery<GetBillersResponse>({
    queryKey: ['billers', page, limit, search, String(categoryId)],
    queryFn: async () => {
      const { data } = await apiClient.get<GetBillersResponse>('billers', {
        params: {
          page,
          limit,
          category_id: categoryId,
          search: search.trim() || undefined,
        },
      });
      return data;
    },
  });
};

export const useBillersInfinite = (
  limit: number = 15,
  search: string = '',
  categoryId: string | number = 'all'
) => {
  return useInfiniteQuery<GetBillersResponse>({
    queryKey: ['billersInfinite', limit, search, String(categoryId)],
    initialPageParam: 1,
    queryFn: async ({ pageParam }) => {
      const { data } = await apiClient.get<GetBillersResponse>('billers', {
        params: {
          page: pageParam,
          limit,
          category_id: categoryId,
          search: search.trim() || undefined,
        },
      });
      return data;
    },
    getNextPageParam: (lastPage) => {
      const current = lastPage?.pagination?.currentPage ?? 1;
      const total = lastPage?.pagination?.totalPages ?? 1;
      return current < total ? current + 1 : undefined;
    },
  });
};

export const useBillerDetails = (id: string | number) => {
  return useQuery<BillerDetailsResponse>({
    queryKey: ['biller', String(id)],
    queryFn: async () => {
      const { data } = await apiClient.get<BillerDetailsResponse>(`billers/${id}`);
      return data;
    },
    enabled: !!id,
  });
};

export const useCreateBiller = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: {
      category_id: number;
      name: string;
      amount: number;
      account_number?: string | null;
      phone_number?: string | null;
      email?: string | null;
      due_date?: string | null;
    }) => {
      const { data } = await apiClient.post('billers', payload);
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['billers'] });
      queryClient.invalidateQueries({ queryKey: ['billersInfinite'] });
      queryClient.invalidateQueries({ queryKey: ['biller'] });
      queryClient.invalidateQueries({ queryKey: ['billsList'] });
      queryClient.invalidateQueries({ queryKey: ['billsListInfinite'] });
      queryClient.invalidateQueries({ queryKey: ['billStats'] });
      queryClient.invalidateQueries({ queryKey: ['billsCalendar'] });
    },
  });
};

export const useUpdateBiller = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      ...payload
    }: {
      id: number | string;
      category_id?: number;
      name?: string;
      amount?: number;
      account_number?: string | null;
      phone_number?: string | null;
      email?: string | null;
      due_date?: string | null;
    }) => {
      const { data } = await apiClient.put(`billers/${id}`, payload);
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['billers'] });
      queryClient.invalidateQueries({ queryKey: ['billersInfinite'] });
      queryClient.invalidateQueries({ queryKey: ['biller'] });
      queryClient.invalidateQueries({ queryKey: ['billsList'] });
      queryClient.invalidateQueries({ queryKey: ['billsListInfinite'] });
    },
  });
};

export const useDeleteBiller = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: number | string) => {
      const { data } = await apiClient.delete(`billers/${id}`);
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['billers'] });
      queryClient.invalidateQueries({ queryKey: ['billersInfinite'] });
      queryClient.invalidateQueries({ queryKey: ['biller'] });
      queryClient.invalidateQueries({ queryKey: ['billsList'] });
      queryClient.invalidateQueries({ queryKey: ['billsListInfinite'] });
      queryClient.invalidateQueries({ queryKey: ['billStats'] });
      queryClient.invalidateQueries({ queryKey: ['billsCalendar'] });
    },
  });
};

export const usePayBiller = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      amount,
      date,
      notes,
      receipt,
    }: {
      id: number | string;
      amount?: number;
      date?: string;
      notes?: string;
      receipt?: ImagePicker.ImagePickerAsset | null;
    }) => {
      if (receipt) {
        const formData = new FormData();
        if (amount !== undefined) formData.append('amount', String(amount));
        if (date) formData.append('date', date);
        if (notes) formData.append('notes', notes);
        formData.append('receipt', prepareImageFormDataFile(receipt, 'receipt') as any);
        const { data } = await apiClient.post(`billers/${id}/pay`, formData, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
        return data;
      }
      const { data } = await apiClient.post(`billers/${id}/pay`, {
        amount,
        date,
        notes,
      });
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['billers'] });
      queryClient.invalidateQueries({ queryKey: ['billersInfinite'] });
      queryClient.invalidateQueries({ queryKey: ['biller'] });
      queryClient.invalidateQueries({ queryKey: ['billsList'] });
      queryClient.invalidateQueries({ queryKey: ['billsListInfinite'] });
      queryClient.invalidateQueries({ queryKey: ['billStats'] });
      queryClient.invalidateQueries({ queryKey: ['billsCalendar'] });
      queryClient.invalidateQueries({ queryKey: ['transactions'] });
      queryClient.invalidateQueries({ queryKey: ['transactionStats'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['reports'] });
    },
  });
};
