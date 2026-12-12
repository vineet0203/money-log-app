import { useQuery, useMutation, useQueryClient, useInfiniteQuery } from '@tanstack/react-query';
import apiClient from './client';

export interface PosProductVariant {
  id: number;
  product_id?: number;
  sku?: string;
  barcode?: string | null;
  title: string;
  cost_price: number;
  mrp: number;
  selling_price: number;
  stock_quantity: number;
  min_stock_alert?: number;
  is_active?: boolean;
}

export interface PosProduct {
  id: number;
  name: string;
  category_id: number | null;
  category_name: string | null;
  brand_id: number | null;
  brand_name: string | null;
  base_unit: string;
  status: 'active' | 'draft' | 'archived';
  variants_count: number;
  total_stock: number;
  variants: PosProductVariant[];
}

export interface PosCategory {
  id: number;
  name: string;
  slug: string;
  is_active: boolean;
  product_count: number;
}

export interface PosProductsPagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
}

export interface PosSettingsData {
  storeName?: string;
  storeTagline?: string;
  storeLogoUrl?: string;
  storeLogoInitial?: string;
  addressLine1?: string;
  addressLine2?: string;
  city?: string;
  state?: string;
  postalCode?: string;
  phone?: string;
  email?: string;
  gstTaxNumber?: string;
  currencySymbol?: string;
  currencyCode?: string;
  taxes?: Array<{ id?: string; name: string; percentage: number }>;
  defaultTaxRate?: number;
  upiId?: string;
  upiPayeeName?: string;
  upiQrType?: 'custom' | 'dynamic' | string;
  upiQrImageUrl?: string;
  cashierName?: string;
  receiptHeaderNote?: string;
  receiptFooterNote?: string;
  returnPolicy?: string;
  showTaxBreakdown?: boolean;
  showCashierName?: boolean;
  showCustomerInfo?: boolean;
  showUpiQrOnReceipt?: boolean;
}

export interface CreatePosOrderPayload {
  customer_name?: string;
  customer_phone?: string;
  customer_email?: string;
  register_label?: string;
  subtotal: number;
  discount_total?: number;
  tax_total?: number;
  grand_total: number;
  payment_mode?: 'Cash' | 'Card' | 'UPI';
  status?: 'pending' | 'completed';
  payment_amount?: number;
  payment_reference?: string;
  items: Array<{
    variant_id: number;
    item_name: string;
    sku: string;
    quantity: number;
    unit_price: number;
    unit_cost?: number;
    discount_amount?: number;
    tax_amount?: number;
    total_amount: number;
  }>;
}

export interface PosOrderItem {
  id: number;
  variant_id?: number;
  item_name: string;
  sku?: string;
  quantity: number;
  unit_price: number;
  total_amount: number;
}

export interface PosOrderReceiptConfig {
  storeName?: string;
  storeTagline?: string;
  storeLogoUrl?: string;
  storeLogoInitial?: string;
  addressLine1?: string;
  addressLine2?: string;
  city?: string;
  state?: string;
  postalCode?: string;
  phone?: string;
  email?: string;
  gstTaxNumber?: string;
  currencySymbol?: string;
  cashierName?: string;
  receiptHeaderNote?: string;
  receiptFooterNote?: string;
  returnPolicy?: string;
  upiId?: string;
  upiPayeeName?: string;
  upiQrType?: string;
  upiQrImageUrl?: string;
  taxes?: Array<{ id?: string; name: string; percentage: number | string; amount?: number }>;
  showTaxBreakdown?: boolean;
  showCashierName?: boolean;
  showCustomerInfo?: boolean;
  showUpiQrOnReceipt?: boolean;
}

export interface PosOrder {
  id: number;
  order_number: string;
  register_label?: string;
  customer_name: string;
  customer_phone: string | null;
  customer_email?: string | null;
  subtotal: number;
  discount_total?: number;
  tax_total: number;
  grand_total: number;
  status: string;
  order_date: string;
  created_at: string;
  items_count?: number;
  total_units?: number;
  payment_mode?: string;
  items?: PosOrderItem[];
  payments?: Array<{
    id: number;
    payment_mode: string;
    amount: number;
    reference_number?: string | null;
  }>;
  receipt_config?: PosOrderReceiptConfig | null;
}

export const usePosCategories = () => {
  return useQuery({
    queryKey: ['pos', 'categories'],
    queryFn: async () => {
      const { data } = await apiClient.get<{ success: boolean; data: PosCategory[] }>(
        'pos/categories',
        { params: { is_active: true } }
      );
      return data.data || [];
    },
  });
};

export const usePosSettings = () => {
  return useQuery({
    queryKey: ['pos', 'settings'],
    queryFn: async () => {
      const { data } = await apiClient.get<{ success: boolean; data: PosSettingsData }>(
        'pos/settings'
      );
      return data.data || {};
    },
  });
};

export const usePosProductsInfinite = (params: {
  search?: string;
  category_id?: string | number;
  limit?: number;
}) => {
  return useInfiniteQuery({
    queryKey: ['pos', 'products', 'infinite', params],
    queryFn: async ({ pageParam = 1 }) => {
      const { data } = await apiClient.get<{
        success: boolean;
        data: PosProduct[];
        pagination: PosProductsPagination;
      }>('pos/products', {
        params: {
          status: 'active',
          limit: params.limit || 15,
          search: params.search || undefined,
          category_id:
            params.category_id && params.category_id !== 'all'
              ? params.category_id
              : undefined,
          page: pageParam,
        },
      });
      return data;
    },
    initialPageParam: 1,
    getNextPageParam: (lastPage) =>
      lastPage.pagination?.hasNextPage ? lastPage.pagination.page + 1 : undefined,
  });
};

export const useCreatePosOrder = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: CreatePosOrderPayload) => {
      const { data } = await apiClient.post<{ success: boolean; data: PosOrder }>(
        'pos/orders',
        payload
      );
      return data.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['pos', 'orders'] });
      queryClient.invalidateQueries({ queryKey: ['pos', 'products'] });
    },
  });
};

export const useMarkPosOrderPaid = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      ...payload
    }: {
      id: number;
      payment_mode?: 'Cash' | 'Card' | 'UPI';
      payment_amount?: number;
      payment_reference?: string;
    }) => {
      const { data } = await apiClient.post<{ success: boolean; data: PosOrder }>(
        `pos/orders/${id}/mark-paid`,
        payload
      );
      return data.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['pos', 'orders'] });
    },
  });
};

export const usePosOrdersInfinite = (params: {
  search?: string;
  start_date?: string;
  end_date?: string;
  limit?: number;
}) => {
  return useInfiniteQuery({
    queryKey: ['pos', 'orders', 'infinite', params],
    queryFn: async ({ pageParam = 1 }) => {
      const { data } = await apiClient.get<{
        success: boolean;
        data: PosOrder[];
        pagination: PosProductsPagination;
      }>('pos/orders', {
        params: {
          limit: params.limit || 15,
          search: params.search || undefined,
          start_date: params.start_date || undefined,
          end_date: params.end_date || undefined,
          page: pageParam,
        },
      });
      return data;
    },
    initialPageParam: 1,
    getNextPageParam: (lastPage) =>
      lastPage.pagination?.hasNextPage ? lastPage.pagination.page + 1 : undefined,
  });
};

export const usePosOrderDetails = (orderId: number | null) => {
  return useQuery({
    queryKey: ['pos', 'orders', 'detail', orderId],
    enabled: Boolean(orderId),
    queryFn: async () => {
      const { data } = await apiClient.get<{ success: boolean; data: PosOrder }>(
        `pos/orders/${orderId}`
      );
      return data.data;
    },
  });
};

export async function fetchOrderReceiptHtml(orderId: number): Promise<string> {
  const { data } = await apiClient.get<{ success: boolean; html: string }>(
    `pos/orders/${orderId}/receipt/html`
  );
  return data.html;
}

export interface ReceiptShareLink {
  url: string;
  pdfUrl: string;
  whatsappUrl: string;
}

/** Signed public web link: opens the receipt on the web app with "Download PDF". */
export async function createReceiptShareLink(orderId: number): Promise<ReceiptShareLink | null> {
  try {
    const { data } = await apiClient.post<{ success: boolean } & ReceiptShareLink>(
      `pos/orders/${orderId}/receipt/share-link`,
      {}
    );
    return data.success ? data : null;
  } catch {
    return null; // WhatsApp text still goes out without the link
  }
}

export const usePosOrderReceiptHtml = (orderId: number | null) => {
  return useQuery({
    queryKey: ['pos', 'orders', 'receipt-html', orderId],
    enabled: Boolean(orderId),
    queryFn: () => fetchOrderReceiptHtml(orderId!),
  });
};

// ==========================================
// POS Returns & Exchanges
// ==========================================

export interface PosReturnItem {
  variant_id: number;
  item_name?: string;
  quantity: number;
  unit_price?: number;
}

export interface PosReturn {
  id: number;
  return_number: string;
  original_order_id: number;
  original_order_number: string;
  order_date: string;
  original_order_total?: number;
  original_customer_name?: string;
  original_customer_phone?: string;
  customer_name: string;
  refund_amount: number;
  refund_mode: 'Store Credit' | 'Cash' | 'Card' | 'UPI';
  status: 'Processed' | 'Pending';
  reason: string;
  items_summary: string | null;
  returned_items?: PosReturnItem[] | null;
  notes?: string | null;
  created_at: string;
}

export interface PosExchangeItem {
  variant_id: number;
  item_name?: string;
  quantity: number;
  unit_price?: number;
}

export interface PosExchange {
  id: number;
  exchange_number: string;
  original_order_id: number;
  original_order_number: string;
  order_date: string;
  original_order_total?: number;
  original_customer_name?: string;
  original_customer_phone?: string;
  customer_name: string;
  returned_desc: string;
  replacement_desc: string;
  price_difference: number;
  payment_mode?: 'Cash' | 'Card' | 'UPI' | 'Store Credit';
  returned_items?: PosExchangeItem[] | null;
  replacement_items?: PosExchangeItem[] | null;
  notes?: string | null;
  status: 'Completed' | 'Pending';
  created_at: string;
}

export interface ReturnEligibilityData {
  order_id: number;
  order_number: string;
  order_date: string;
  customer_name: string;
  grand_total: number;
  order_status?: string;
  return_window_days: number;
  days_elapsed: number;
  days_remaining: number;
  is_eligible: boolean;
  policy_message: string;
}

export interface CreatePosReturnPayload {
  original_order_id: number;
  refund_amount: number;
  refund_mode?: 'Store Credit' | 'Cash' | 'Card' | 'UPI';
  reason?: string;
  items_summary?: string;
  notes?: string;
  returned_items?: Array<{
    variant_id: number;
    item_name?: string;
    unit_price?: number;
    quantity: number;
  }>;
}

export interface CreatePosExchangePayload {
  original_order_id: number;
  returned_items: Array<{
    variant_id: number;
    item_name?: string;
    quantity: number;
    unit_price?: number;
  }>;
  replacement_items: Array<{
    variant_id: number;
    item_name?: string;
    quantity: number;
    unit_price?: number;
  }>;
  price_difference: number;
  payment_mode?: 'Cash' | 'Card' | 'UPI' | 'Store Credit';
  notes?: string;
}

export const usePosReturnsInfinite = (params: {
  search?: string;
  start_date?: string;
  end_date?: string;
  limit?: number;
}) => {
  return useInfiniteQuery({
    queryKey: ['pos', 'returns', 'infinite', params],
    queryFn: async ({ pageParam = 1 }) => {
      const { data } = await apiClient.get<{
        success: boolean;
        data: PosReturn[];
        pagination: {
          page: number;
          limit: number;
          total: number;
          totalPages: number;
        };
      }>('pos/returns', {
        params: {
          limit: params.limit || 15,
          search: params.search || undefined,
          start_date: params.start_date || undefined,
          end_date: params.end_date || undefined,
          page: pageParam,
        },
      });
      return data;
    },
    initialPageParam: 1,
    getNextPageParam: (lastPage) => {
      const p = lastPage.pagination;
      return p && p.page < p.totalPages ? p.page + 1 : undefined;
    },
  });
};

export const usePosExchangesInfinite = (params: {
  search?: string;
  start_date?: string;
  end_date?: string;
  limit?: number;
}) => {
  return useInfiniteQuery({
    queryKey: ['pos', 'exchanges', 'infinite', params],
    queryFn: async ({ pageParam = 1 }) => {
      const { data } = await apiClient.get<{
        success: boolean;
        data: PosExchange[];
        pagination: {
          page: number;
          limit: number;
          total: number;
          totalPages: number;
        };
      }>('pos/returns/exchanges', {
        params: {
          limit: params.limit || 15,
          search: params.search || undefined,
          start_date: params.start_date || undefined,
          end_date: params.end_date || undefined,
          page: pageParam,
        },
      });
      return data;
    },
    initialPageParam: 1,
    getNextPageParam: (lastPage) => {
      const p = lastPage.pagination;
      return p && p.page < p.totalPages ? p.page + 1 : undefined;
    },
  });
};

export const useCheckReturnEligibility = (orderId: number | null) => {
  return useQuery({
    queryKey: ['pos', 'returns', 'eligibility', orderId],
    enabled: Boolean(orderId),
    queryFn: async () => {
      const { data } = await apiClient.get<{ success: boolean; data: ReturnEligibilityData }>(
        `pos/returns/check-eligibility/${orderId}`
      );
      return data.data;
    },
  });
};

export const useCreatePosReturn = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: CreatePosReturnPayload) => {
      const { data } = await apiClient.post<{ success: boolean; data: PosReturn }>(
        'pos/returns',
        payload
      );
      return data.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['pos', 'returns'] });
      queryClient.invalidateQueries({ queryKey: ['pos', 'orders'] });
      queryClient.invalidateQueries({ queryKey: ['pos', 'products'] });
    },
  });
};

export const useCreatePosExchange = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: CreatePosExchangePayload) => {
      const { data } = await apiClient.post<{ success: boolean; data: PosExchange }>(
        'pos/returns/exchange',
        payload
      );
      return data.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['pos', 'exchanges'] });
      queryClient.invalidateQueries({ queryKey: ['pos', 'returns'] });
      queryClient.invalidateQueries({ queryKey: ['pos', 'orders'] });
      queryClient.invalidateQueries({ queryKey: ['pos', 'products'] });
    },
  });
};

let pendingReturnIntent: { orderId: number; mode: 'return' | 'exchange' } | null = null;

export function setPendingReturnIntent(intent: { orderId: number; mode: 'return' | 'exchange' }) {
  pendingReturnIntent = intent;
}

export function consumePendingReturnIntent() {
  const next = pendingReturnIntent;
  pendingReturnIntent = null;
  return next;
}
