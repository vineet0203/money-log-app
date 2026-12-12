import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  RefreshControl,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import DateTimePicker from '@react-native-community/datetimepicker';
import dayjs from 'dayjs';
import Toast from 'react-native-toast-message';
import Header from '../components/common/Header';
import SearchBar from '../components/common/SearchBar';
import { formatDate } from '../utils/date';
import {
  consumePendingReturnIntent,
  PosExchange,
  PosOrder,
  PosProduct,
  PosReturn,
  useCheckReturnEligibility,
  useCreatePosExchange,
  useCreatePosReturn,
  usePosExchangesInfinite,
  usePosOrderDetails,
  usePosOrdersInfinite,
  usePosProductsInfinite,
  usePosReturnsInfinite,
  usePosSettings,
} from '../api/pos';

type ActiveView = 'returns' | 'exchanges';
type DatePreset = 'all' | 'today' | '7days' | 'this_month' | 'custom';
type ProcessType = 'return' | 'exchange';
type RefundMode = 'Store Credit' | 'Cash' | 'Card' | 'UPI';
type ExchangePaymentMode = 'Cash' | 'Card' | 'UPI' | 'Store Credit';

const REFUND_MODES: RefundMode[] = ['Store Credit', 'Cash', 'Card', 'UPI'];
const EXCHANGE_MODES: ExchangePaymentMode[] = ['Cash', 'Card', 'UPI', 'Store Credit'];
const RETURN_REASONS = [
  'Customer Return',
  'Damaged / Defective',
  'Wrong Item',
  'Size / Fit Issue',
  'Other',
];

// Applied via `style` (not a conditional `shadow-*` className): toggling NativeWind
// shadow classes remounts the component and loses the navigation context.
const ACTIVE_TAB_SHADOW = {
  shadowColor: '#000',
  shadowOffset: { width: 0, height: 1 },
  shadowOpacity: 0.05,
  shadowRadius: 2,
  elevation: 1,
};

export default function ReturnsScreen() {
  const insets = useSafeAreaInsets();

  const [activeView, setActiveView] = useState<ActiveView>('returns');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [datePreset, setDatePreset] = useState<DatePreset>('all');
  const [customStartDate, setCustomStartDate] = useState<Date>(() =>
    dayjs().startOf('month').toDate()
  );
  const [customEndDate, setCustomEndDate] = useState<Date>(() => new Date());
  const [pickerTarget, setPickerTarget] = useState<'start' | 'end' | null>(null);

  // Detail bottom sheets
  const [selectedReturn, setSelectedReturn] = useState<PosReturn | null>(null);
  const [selectedExchange, setSelectedExchange] = useState<PosExchange | null>(null);

  // Process Return / Exchange modal state
  const [isProcessOpen, setIsProcessOpen] = useState(false);
  const [processType, setProcessType] = useState<ProcessType>('return');
  const [orderSearch, setOrderSearch] = useState('');
  const [selectedOrderId, setSelectedOrderId] = useState<number | null>(null);

  // Return form state
  const [returnItems, setReturnItems] = useState<Record<number, number>>({});
  const [refundMode, setRefundMode] = useState<RefundMode>('Store Credit');
  const [returnReason, setReturnReason] = useState('Customer Return');
  const [returnNotes, setReturnNotes] = useState('');

  // Exchange form state
  const [exchangeReturnedItems, setExchangeReturnedItems] = useState<Record<number, number>>({});
  const [exchangeReplacementItems, setExchangeReplacementItems] = useState<
    Array<{ variant_id: number; item_name: string; unit_price: number; quantity: number }>
  >([]);
  const [catalogSearch, setCatalogSearch] = useState('');
  const [exchangePaymentMode, setExchangePaymentMode] = useState<ExchangePaymentMode>('Cash');
  const [exchangeNotes, setExchangeNotes] = useState('');

  const { data: posSettings } = usePosSettings();
  const sym = posSettings?.currencySymbol || '$';

  // Open directly when launched from Sales History quick actions
  useEffect(() => {
    const intent = consumePendingReturnIntent();
    if (intent && intent.orderId > 0) {
      setSelectedOrderId(intent.orderId);
      setProcessType(intent.mode);
      setReturnItems({});
      setExchangeReturnedItems({});
      setExchangeReplacementItems([]);
      setIsProcessOpen(true);
    }
  }, []);

  const { startDateStr, endDateStr } = useMemo(() => {
    const today = dayjs();
    if (datePreset === 'today') {
      const d = today.format('YYYY-MM-DD');
      return { startDateStr: d, endDateStr: d };
    }
    if (datePreset === '7days') {
      return {
        startDateStr: today.subtract(6, 'day').format('YYYY-MM-DD'),
        endDateStr: today.format('YYYY-MM-DD'),
      };
    }
    if (datePreset === 'this_month') {
      return {
        startDateStr: today.startOf('month').format('YYYY-MM-DD'),
        endDateStr: today.format('YYYY-MM-DD'),
      };
    }
    if (datePreset === 'custom') {
      const s = dayjs(customStartDate);
      const e = dayjs(customEndDate);
      const [from, to] = s.isAfter(e) ? [e, s] : [s, e];
      return {
        startDateStr: from.format('YYYY-MM-DD'),
        endDateStr: to.format('YYYY-MM-DD'),
      };
    }
    return { startDateStr: undefined, endDateStr: undefined };
  }, [datePreset, customStartDate, customEndDate]);

  const returnsQuery = usePosReturnsInfinite({
    search: debouncedSearch || undefined,
    start_date: startDateStr,
    end_date: endDateStr,
    limit: 15,
  });

  const exchangesQuery = usePosExchangesInfinite({
    search: debouncedSearch || undefined,
    start_date: startDateStr,
    end_date: endDateStr,
    limit: 15,
  });

  const returns = useMemo(
    () => (returnsQuery.data?.pages || []).flatMap((p) => p.data || []),
    [returnsQuery.data]
  );

  const exchanges = useMemo(
    () => (exchangesQuery.data?.pages || []).flatMap((p) => p.data || []),
    [exchangesQuery.data]
  );

  // Orders & Products for Process Modal
  const modalOrdersQuery = usePosOrdersInfinite({
    search: orderSearch || undefined,
    limit: 10,
  });
  const modalOrders = useMemo(
    () => (modalOrdersQuery.data?.pages || []).flatMap((p) => p.data || []),
    [modalOrdersQuery.data]
  );

  const { data: selectedOrderDetails, isLoading: isOrderDetailsLoading } =
    usePosOrderDetails(selectedOrderId);
  const { data: eligibility, isLoading: isCheckingEligibility } =
    useCheckReturnEligibility(selectedOrderId);

  const catalogQuery = usePosProductsInfinite({
    search: catalogSearch || undefined,
    limit: 10,
  });
  const catalogProducts = useMemo(
    () => (catalogQuery.data?.pages || []).flatMap((p) => p.data || []),
    [catalogQuery.data]
  );

  const createReturn = useCreatePosReturn();
  const createExchange = useCreatePosExchange();

  const openProcessModal = (mode: ProcessType = 'return') => {
    setProcessType(mode);
    setOrderSearch('');
    setSelectedOrderId(null);
    setReturnItems({});
    setRefundMode('Store Credit');
    setReturnReason('Customer Return');
    setReturnNotes('');
    setExchangeReturnedItems({});
    setExchangeReplacementItems([]);
    setCatalogSearch('');
    setExchangePaymentMode('Cash');
    setExchangeNotes('');
    setIsProcessOpen(true);
  };

  // Calculations for Return
  const returnCalc = useMemo(() => {
    const items = selectedOrderDetails?.items || [];
    let total = 0;
    const selected: Array<{
      variant_id: number;
      item_name: string;
      unit_price: number;
      quantity: number;
    }> = [];
    for (const item of items) {
      const vid = Number(item.variant_id || 0);
      if (!vid) continue;
      const q = returnItems[vid] || 0;
      if (q > 0) {
        const price = Number(item.unit_price || 0);
        total += price * q;
        selected.push({
          variant_id: vid,
          item_name: item.item_name,
          unit_price: price,
          quantity: q,
        });
      }
    }
    return {
      total: Number(total.toFixed(2)),
      selected,
      summary: selected.map((s) => `${s.item_name} x${s.quantity}`).join(', '),
    };
  }, [selectedOrderDetails, returnItems]);

  // Calculations for Exchange
  const exchangeCalc = useMemo(() => {
    const items = selectedOrderDetails?.items || [];
    let returnedTotal = 0;
    const returnedList: Array<{
      variant_id: number;
      item_name: string;
      unit_price: number;
      quantity: number;
    }> = [];
    for (const item of items) {
      const vid = Number(item.variant_id || 0);
      if (!vid) continue;
      const q = exchangeReturnedItems[vid] || 0;
      if (q > 0) {
        const price = Number(item.unit_price || 0);
        returnedTotal += price * q;
        returnedList.push({
          variant_id: vid,
          item_name: item.item_name,
          unit_price: price,
          quantity: q,
        });
      }
    }
    const replacementTotal = exchangeReplacementItems.reduce(
      (sum, it) => sum + Number(it.unit_price || 0) * it.quantity,
      0
    );
    const diff = Number((replacementTotal - returnedTotal).toFixed(2));
    return {
      returnedTotal: Number(returnedTotal.toFixed(2)),
      replacementTotal: Number(replacementTotal.toFixed(2)),
      diff,
      returnedList,
    };
  }, [selectedOrderDetails, exchangeReturnedItems, exchangeReplacementItems]);

  const handleAddReplacementVariant = (
    product: PosProduct,
    variant: NonNullable<PosProduct['variants']>[number]
  ) => {
    if ((variant.stock_quantity || 0) <= 0) return;
    const label =
      variant.title && variant.title !== 'Default' && variant.title !== 'Standard'
        ? `${product.name} (${variant.title})`
        : product.name;
    setExchangeReplacementItems((prev) => {
      const idx = prev.findIndex((i) => i.variant_id === variant.id);
      if (idx > -1) {
        const next = [...prev];
        next[idx] = { ...next[idx], quantity: next[idx].quantity + 1 };
        return next;
      }
      return [
        ...prev,
        {
          variant_id: variant.id,
          item_name: label,
          unit_price: Number(variant.selling_price || 0),
          quantity: 1,
        },
      ];
    });
  };

  const handleUpdateReplacementQty = (variantId: number, delta: number) => {
    setExchangeReplacementItems((prev) =>
      prev
        .map((it) => {
          if (it.variant_id !== variantId) return it;
          const nextQty = it.quantity + delta;
          return nextQty > 0 ? { ...it, quantity: nextQty } : null;
        })
        .filter(Boolean) as Array<{
        variant_id: number;
        item_name: string;
        unit_price: number;
        quantity: number;
      }>
    );
  };

  const handleSubmitReturn = async () => {
    if (!selectedOrderId || returnCalc.selected.length === 0) {
      Toast.show({ type: 'error', text1: 'Select at least one item to return' });
      return;
    }
    try {
      const created = await createReturn.mutateAsync({
        original_order_id: selectedOrderId,
        refund_amount: returnCalc.total,
        refund_mode: refundMode,
        reason: returnReason,
        items_summary: returnCalc.summary,
        notes: returnNotes.trim() || undefined,
        returned_items: returnCalc.selected,
      });
      Toast.show({
        type: 'success',
        text1: `Return ${created.return_number} processed!`,
      });
      setIsProcessOpen(false);
      setActiveView('returns');
    } catch (err: any) {
      Toast.show({
        type: 'error',
        text1: err?.response?.data?.error || 'Failed to process return',
      });
    }
  };

  const handleSubmitExchange = async () => {
    if (!selectedOrderId || exchangeCalc.returnedList.length === 0) {
      Toast.show({ type: 'error', text1: 'Select at least one item being returned' });
      return;
    }
    if (exchangeReplacementItems.length === 0) {
      Toast.show({ type: 'error', text1: 'Add at least one replacement item' });
      return;
    }
    try {
      const created = await createExchange.mutateAsync({
        original_order_id: selectedOrderId,
        returned_items: exchangeCalc.returnedList,
        replacement_items: exchangeReplacementItems,
        price_difference: exchangeCalc.diff,
        payment_mode: exchangePaymentMode,
        notes: exchangeNotes.trim() || undefined,
      });
      Toast.show({
        type: 'success',
        text1: `Exchange ${created.exchange_number} completed!`,
      });
      setIsProcessOpen(false);
      setActiveView('exchanges');
    } catch (err: any) {
      Toast.show({
        type: 'error',
        text1: err?.response?.data?.error || 'Failed to process exchange',
      });
    }
  };

  const currentQuery = activeView === 'returns' ? returnsQuery : exchangesQuery;

  return (
    <View className="flex-1 bg-slate-50">
      <Header title="Returns & Exchanges" showBack />

      {/* Sub-Tabs + New Button + Search + Date Filter */}
      <View className="px-4 pt-3 pb-2.5 bg-white border-b border-slate-100">
        <View className="flex-row items-center gap-2 mb-3">
          <View className="flex-1 flex-row bg-slate-100 p-1 rounded-xl">
            <TouchableOpacity
              onPress={() => setActiveView('returns')}
              activeOpacity={0.85}
              style={activeView === 'returns' ? ACTIVE_TAB_SHADOW : undefined}
              className={`flex-1 py-2 rounded-lg flex-row items-center justify-center gap-1.5 ${
                activeView === 'returns' ? 'bg-white' : ''
              }`}
            >
              <Ionicons
                name="return-up-back-outline"
                size={14}
                color={activeView === 'returns' ? '#E11D48' : '#64748B'}
              />
              <Text
                className={`text-xs font-bold ${
                  activeView === 'returns' ? 'text-slate-900' : 'text-slate-500'
                }`}
              >
                Returns ({returns.length})
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => setActiveView('exchanges')}
              activeOpacity={0.85}
              style={activeView === 'exchanges' ? ACTIVE_TAB_SHADOW : undefined}
              className={`flex-1 py-2 rounded-lg flex-row items-center justify-center gap-1.5 ${
                activeView === 'exchanges' ? 'bg-white' : ''
              }`}
            >
              <Ionicons
                name="swap-horizontal-outline"
                size={14}
                color={activeView === 'exchanges' ? '#2563EB' : '#64748B'}
              />
              <Text
                className={`text-xs font-bold ${
                  activeView === 'exchanges' ? 'text-slate-900' : 'text-slate-500'
                }`}
              >
                Exchanges ({exchanges.length})
              </Text>
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            onPress={() => openProcessModal(activeView === 'exchanges' ? 'exchange' : 'return')}
            activeOpacity={0.85}
            className="bg-[#159A1D] px-3 py-2.5 rounded-xl flex-row items-center gap-1"
          >
            <Ionicons name="add" size={16} color="#FFFFFF" />
            <Text className="text-xs font-extrabold text-white">New</Text>
          </TouchableOpacity>
        </View>

        <SearchBar
          onSearch={(q) => setDebouncedSearch(q.trim())}
          debounceMs={300}
          placeholder={
            activeView === 'returns'
              ? 'Search return #, invoice #, or customer...'
              : 'Search exchange #, invoice #, or customer...'
          }
        />

        <ScrollView horizontal showsHorizontalScrollIndicator={false} className="mt-2.5">
          <View className="flex-row items-center gap-2 pb-0.5">
            {(
              [
                { id: 'all', label: 'All Dates' },
                { id: 'today', label: 'Today' },
                { id: '7days', label: 'Last 7 Days' },
                { id: 'this_month', label: 'This Month' },
                { id: 'custom', label: 'Custom' },
              ] as Array<{ id: DatePreset; label: string }>
            ).map((preset) => {
              const active = datePreset === preset.id;
              return (
                <TouchableOpacity
                  key={preset.id}
                  onPress={() => setDatePreset(preset.id)}
                  activeOpacity={0.8}
                  className={`px-3 py-1.5 rounded-full border flex-row items-center gap-1 ${
                    active ? 'bg-[#159A1D] border-[#159A1D]' : 'bg-slate-50 border-slate-200'
                  }`}
                >
                  {preset.id === 'custom' && (
                    <Ionicons
                      name="calendar-outline"
                      size={12}
                      color={active ? '#FFFFFF' : '#475569'}
                    />
                  )}
                  <Text
                    className={`text-xs font-bold ${active ? 'text-white' : 'text-slate-600'}`}
                  >
                    {preset.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </ScrollView>

        {datePreset === 'custom' && (
          <View className="flex-row items-center gap-2 mt-2.5">
            <TouchableOpacity
              onPress={() => setPickerTarget('start')}
              activeOpacity={0.8}
              className="flex-1 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 flex-row items-center justify-between"
            >
              <Text className="text-[11px] font-semibold text-slate-500">From</Text>
              <Text className="text-xs font-bold text-slate-800">
                {formatDate(customStartDate)}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => setPickerTarget('end')}
              activeOpacity={0.8}
              className="flex-1 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 flex-row items-center justify-between"
            >
              <Text className="text-[11px] font-semibold text-slate-500">To</Text>
              <Text className="text-xs font-bold text-slate-800">
                {formatDate(customEndDate)}
              </Text>
            </TouchableOpacity>
          </View>
        )}
      </View>

      {/* Listing */}
      {currentQuery.isLoading &&
      (activeView === 'returns' ? returns.length === 0 : exchanges.length === 0) ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color="#159A1D" />
        </View>
      ) : activeView === 'returns' ? (
        <FlatList
          data={returns}
          keyExtractor={(item: PosReturn) => String(item.id)}
          contentContainerStyle={{ padding: 16, paddingBottom: Math.max(insets.bottom, 20) + 12 }}
          refreshControl={
            <RefreshControl
              refreshing={returnsQuery.isRefetching && !returnsQuery.isLoading}
              onRefresh={returnsQuery.refetch}
              tintColor="#159A1D"
            />
          }
          onEndReached={() => {
            if (returnsQuery.hasNextPage && !returnsQuery.isFetchingNextPage) {
              returnsQuery.fetchNextPage();
            }
          }}
          onEndReachedThreshold={0.4}
          ListEmptyComponent={
            <View className="bg-white rounded-2xl border border-slate-100 p-8 items-center mt-4">
              <Ionicons name="return-up-back-outline" size={32} color="#94A3B8" />
              <Text className="text-sm font-bold text-slate-700 mt-3">No returns found</Text>
              <Text className="text-xs text-slate-400 text-center mt-1">
                Tap "+ New" to process a return & refund.
              </Text>
            </View>
          }
          ListFooterComponent={
            returnsQuery.isFetchingNextPage ? (
              <ActivityIndicator color="#159A1D" className="my-4" />
            ) : null
          }
          renderItem={({ item }) => (
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={() => setSelectedReturn(item)}
              className="bg-white rounded-2xl border border-slate-100 p-4 mb-3 shadow-sm shadow-slate-100"
            >
              <View className="flex-row items-start justify-between">
                <View className="flex-1 mr-3">
                  <View className="flex-row items-center gap-2">
                    <Text className="text-sm font-extrabold text-slate-900">
                      {item.return_number}
                    </Text>
                    <View className="px-2 py-0.5 rounded-full bg-rose-50">
                      <Text className="text-[10px] font-bold text-rose-600">
                        {item.refund_mode}
                      </Text>
                    </View>
                  </View>
                  <Text className="text-xs font-semibold text-slate-700 mt-1">
                    {item.customer_name || 'Walk-in Customer'} • {item.original_order_number}
                  </Text>
                  <Text className="text-[11px] text-slate-400 mt-1" numberOfLines={1}>
                    {formatDate(item.created_at)} • {item.reason}
                  </Text>
                </View>

                <View className="items-end">
                  <Text className="text-base font-black text-rose-600">
                    -{sym}
                    {Number(item.refund_amount || 0).toFixed(2)}
                  </Text>
                  <Text className="text-[11px] font-bold text-[#159A1D] mt-2">
                    View Details
                  </Text>
                </View>
              </View>
            </TouchableOpacity>
          )}
        />
      ) : (
        <FlatList
          data={exchanges}
          keyExtractor={(item: PosExchange) => String(item.id)}
          contentContainerStyle={{ padding: 16, paddingBottom: Math.max(insets.bottom, 20) + 12 }}
          refreshControl={
            <RefreshControl
              refreshing={exchangesQuery.isRefetching && !exchangesQuery.isLoading}
              onRefresh={exchangesQuery.refetch}
              tintColor="#159A1D"
            />
          }
          onEndReached={() => {
            if (exchangesQuery.hasNextPage && !exchangesQuery.isFetchingNextPage) {
              exchangesQuery.fetchNextPage();
            }
          }}
          onEndReachedThreshold={0.4}
          ListEmptyComponent={
            <View className="bg-white rounded-2xl border border-slate-100 p-8 items-center mt-4">
              <Ionicons name="swap-horizontal-outline" size={32} color="#94A3B8" />
              <Text className="text-sm font-bold text-slate-700 mt-3">No exchanges found</Text>
              <Text className="text-xs text-slate-400 text-center mt-1">
                Tap "+ New" to process an item exchange.
              </Text>
            </View>
          }
          ListFooterComponent={
            exchangesQuery.isFetchingNextPage ? (
              <ActivityIndicator color="#159A1D" className="my-4" />
            ) : null
          }
          renderItem={({ item }) => {
            const diff = Number(item.price_difference || 0);
            return (
              <TouchableOpacity
                activeOpacity={0.8}
                onPress={() => setSelectedExchange(item)}
                className="bg-white rounded-2xl border border-slate-100 p-4 mb-3 shadow-sm shadow-slate-100"
              >
                <View className="flex-row items-start justify-between">
                  <View className="flex-1 mr-3">
                    <View className="flex-row items-center gap-2">
                      <Text className="text-sm font-extrabold text-slate-900">
                        {item.exchange_number}
                      </Text>
                      <View className="px-2 py-0.5 rounded-full bg-blue-50">
                        <Text className="text-[10px] font-bold text-blue-600">
                          {item.status || 'Completed'}
                        </Text>
                      </View>
                    </View>
                    <Text className="text-xs font-semibold text-slate-700 mt-1">
                      {item.customer_name || 'Walk-in Customer'} • {item.original_order_number}
                    </Text>
                    <Text className="text-[11px] text-slate-400 mt-1" numberOfLines={1}>
                      {formatDate(item.created_at)} • {item.replacement_desc || 'Exchanged'}
                    </Text>
                  </View>

                  <View className="items-end">
                    <Text
                      className={`text-base font-black ${
                        diff > 0 ? 'text-[#159A1D]' : diff < 0 ? 'text-rose-600' : 'text-slate-700'
                      }`}
                    >
                      {diff > 0 ? `+${sym}${diff.toFixed(2)}` : diff < 0 ? `-${sym}${Math.abs(diff).toFixed(2)}` : `${sym}0.00`}
                    </Text>
                    <Text className="text-[11px] font-bold text-[#159A1D] mt-2">
                      View Details
                    </Text>
                  </View>
                </View>
              </TouchableOpacity>
            );
          }}
        />
      )}

      {/* Return Detail Bottom Sheet */}
      <Modal
        visible={Boolean(selectedReturn)}
        animationType="slide"
        transparent
        onRequestClose={() => setSelectedReturn(null)}
      >
        <View className="flex-1 justify-end bg-slate-900/50">
          <View
            className="bg-white rounded-t-3xl px-4 pt-4 max-h-[85%]"
            style={{ paddingBottom: Math.max(insets.bottom, 16) + 8 }}
          >
            <View className="flex-row items-center justify-between mb-3">
              <Text className="text-base font-extrabold text-slate-900">
                {selectedReturn?.return_number}
              </Text>
              <TouchableOpacity
                onPress={() => setSelectedReturn(null)}
                className="p-1.5 rounded-full bg-slate-100"
              >
                <Ionicons name="close" size={18} color="#0F172A" />
              </TouchableOpacity>
            </View>
            {selectedReturn && (
              <ScrollView showsVerticalScrollIndicator={false}>
                <View className="bg-slate-50 rounded-2xl p-3.5 border border-slate-100 mb-3">
                  <Text className="text-xs text-slate-500">Original Invoice</Text>
                  <Text className="text-sm font-bold text-slate-900 mt-0.5">
                    {selectedReturn.original_order_number} • {selectedReturn.customer_name}
                  </Text>
                  <Text className="text-xs text-slate-500 mt-2">
                    Date: {formatDate(selectedReturn.created_at)} • Mode: {selectedReturn.refund_mode}
                  </Text>
                  <Text className="text-xs text-slate-500 mt-1">
                    Reason: {selectedReturn.reason}
                  </Text>
                </View>

                <Text className="text-xs font-bold text-slate-500 uppercase mb-2">
                  Returned Items
                </Text>
                {(selectedReturn.returned_items || []).length > 0 ? (
                  (selectedReturn.returned_items || []).map((ri, idx) => (
                    <View
                      key={`${ri.variant_id}-${idx}`}
                      className="flex-row items-center justify-between py-2 border-b border-slate-100"
                    >
                      <Text className="text-xs font-semibold text-slate-800 flex-1 mr-2">
                        {ri.item_name || `Variant #${ri.variant_id}`} × {ri.quantity}
                      </Text>
                      {ri.unit_price !== undefined && (
                        <Text className="text-xs font-bold text-slate-900">
                          {sym}
                          {(Number(ri.unit_price) * ri.quantity).toFixed(2)}
                        </Text>
                      )}
                    </View>
                  ))
                ) : (
                  <Text className="text-xs text-slate-600 mb-2">
                    {selectedReturn.items_summary || 'Full / partial order return'}
                  </Text>
                )}

                <View className="flex-row items-center justify-between pt-3 mt-2">
                  <Text className="text-sm font-bold text-slate-700">Total Refunded</Text>
                  <Text className="text-lg font-black text-rose-600">
                    -{sym}
                    {Number(selectedReturn.refund_amount || 0).toFixed(2)}
                  </Text>
                </View>
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>

      {/* Exchange Detail Bottom Sheet */}
      <Modal
        visible={Boolean(selectedExchange)}
        animationType="slide"
        transparent
        onRequestClose={() => setSelectedExchange(null)}
      >
        <View className="flex-1 justify-end bg-slate-900/50">
          <View
            className="bg-white rounded-t-3xl px-4 pt-4 max-h-[85%]"
            style={{ paddingBottom: Math.max(insets.bottom, 16) + 8 }}
          >
            <View className="flex-row items-center justify-between mb-3">
              <Text className="text-base font-extrabold text-slate-900">
                {selectedExchange?.exchange_number}
              </Text>
              <TouchableOpacity
                onPress={() => setSelectedExchange(null)}
                className="p-1.5 rounded-full bg-slate-100"
              >
                <Ionicons name="close" size={18} color="#0F172A" />
              </TouchableOpacity>
            </View>
            {selectedExchange && (
              <ScrollView showsVerticalScrollIndicator={false}>
                <View className="bg-slate-50 rounded-2xl p-3.5 border border-slate-100 mb-3">
                  <Text className="text-xs text-slate-500">Original Invoice</Text>
                  <Text className="text-sm font-bold text-slate-900 mt-0.5">
                    {selectedExchange.original_order_number} • {selectedExchange.customer_name}
                  </Text>
                  <Text className="text-xs text-slate-500 mt-2">
                    Date: {formatDate(selectedExchange.created_at)} • Payment:{' '}
                    {selectedExchange.payment_mode || 'Cash'}
                  </Text>
                </View>

                <Text className="text-xs font-bold text-rose-600 uppercase mb-1.5">
                  Returned Items
                </Text>
                <Text className="text-xs text-slate-700 mb-3">
                  {selectedExchange.returned_desc || 'N/A'}
                </Text>

                <Text className="text-xs font-bold text-[#159A1D] uppercase mb-1.5">
                  Replacement Items
                </Text>
                <Text className="text-xs text-slate-700 mb-3">
                  {selectedExchange.replacement_desc || 'N/A'}
                </Text>

                <View className="flex-row items-center justify-between pt-3 border-t border-slate-100">
                  <Text className="text-sm font-bold text-slate-700">Price Difference</Text>
                  <Text className="text-lg font-black text-slate-900">
                    {Number(selectedExchange.price_difference || 0) >= 0 ? '+' : '-'}
                    {sym}
                    {Math.abs(Number(selectedExchange.price_difference || 0)).toFixed(2)}
                  </Text>
                </View>
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>

      {/* Process Return / Exchange Modal */}
      <Modal
        visible={isProcessOpen}
        animationType="slide"
        transparent
        onRequestClose={() => setIsProcessOpen(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          className="flex-1 justify-end bg-slate-900/50"
        >
          <View
            className="bg-slate-50 rounded-t-3xl px-4 pt-4 h-[90%]"
            style={{ paddingBottom: Math.max(insets.bottom, 16) + 8 }}
          >
            <View className="flex-row items-center justify-between mb-3">
              <Text className="text-base font-extrabold text-slate-900">
                Process Return / Exchange
              </Text>
              <TouchableOpacity
                onPress={() => setIsProcessOpen(false)}
                className="p-1.5 rounded-full bg-white border border-slate-200"
              >
                <Ionicons name="close" size={18} color="#0F172A" />
              </TouchableOpacity>
            </View>

            {/* Mode Switcher */}
            <View className="flex-row bg-slate-200/80 p-1 rounded-xl mb-3">
              <TouchableOpacity
                onPress={() => setProcessType('return')}
                style={processType === 'return' ? ACTIVE_TAB_SHADOW : undefined}
              className={`flex-1 py-2 rounded-lg items-center ${
                  processType === 'return' ? 'bg-white' : ''
                }`}
              >
                <Text
                  className={`text-xs font-bold ${
                    processType === 'return' ? 'text-rose-600' : 'text-slate-600'
                  }`}
                >
                  Return & Refund
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => setProcessType('exchange')}
                style={processType === 'exchange' ? ACTIVE_TAB_SHADOW : undefined}
              className={`flex-1 py-2 rounded-lg items-center ${
                  processType === 'exchange' ? 'bg-white' : ''
                }`}
              >
                <Text
                  className={`text-xs font-bold ${
                    processType === 'exchange' ? 'text-blue-600' : 'text-slate-600'
                  }`}
                >
                  Exchange Items
                </Text>
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} className="flex-1">
              {/* Step 1: Select Order */}
              {!selectedOrderId ? (
                <View className="bg-white rounded-2xl p-3.5 border border-slate-200">
                  <Text className="text-xs font-bold text-slate-700 mb-2">
                    1. Select Original Sales Order
                  </Text>
                  <TextInput
                    value={orderSearch}
                    onChangeText={setOrderSearch}
                    placeholder="Search invoice # or customer..."
                    placeholderTextColor="#94A3B8"
                    className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 mb-3"
                  />
                  {modalOrdersQuery.isLoading ? (
                    <ActivityIndicator color="#159A1D" className="my-4" />
                  ) : (
                    modalOrders
                      .filter((o: PosOrder) => o.status !== 'pending' && o.status !== 'voided')
                      .map((ord: PosOrder) => (
                        <TouchableOpacity
                          key={ord.id}
                          onPress={() => {
                            setSelectedOrderId(ord.id);
                            setReturnItems({});
                            setExchangeReturnedItems({});
                          }}
                          className="py-2.5 px-3 rounded-xl border border-slate-100 bg-slate-50/70 mb-2 flex-row items-center justify-between"
                        >
                          <View className="flex-1 mr-2">
                            <Text className="text-xs font-extrabold text-slate-900">
                              {ord.order_number}
                            </Text>
                            <Text className="text-[11px] text-slate-500">
                              {ord.customer_name} • {formatDate(ord.order_date || ord.created_at)}
                            </Text>
                          </View>
                          <Text className="text-xs font-black text-slate-900">
                            {sym}
                            {Number(ord.grand_total || 0).toFixed(2)}
                          </Text>
                        </TouchableOpacity>
                      ))
                  )}
                </View>
              ) : (
                <View className="gap-3 pb-4">
                  {/* Selected Order Banner + Eligibility */}
                  <View className="bg-white rounded-2xl p-3.5 border border-slate-200">
                    <View className="flex-row items-center justify-between">
                      <View>
                        <Text className="text-xs font-extrabold text-slate-900">
                          {selectedOrderDetails?.order_number || `Order #${selectedOrderId}`}
                        </Text>
                        <Text className="text-[11px] text-slate-500">
                          {selectedOrderDetails?.customer_name || 'Walk-in Customer'}
                        </Text>
                      </View>
                      <TouchableOpacity
                        onPress={() => setSelectedOrderId(null)}
                        className="px-2.5 py-1 rounded-lg bg-slate-100"
                      >
                        <Text className="text-[11px] font-bold text-slate-700">Change</Text>
                      </TouchableOpacity>
                    </View>

                    {isCheckingEligibility ? (
                      <ActivityIndicator size="small" color="#159A1D" className="mt-2" />
                    ) : eligibility ? (
                      <View
                        className={`mt-2.5 px-3 py-2 rounded-xl border ${
                          eligibility.is_eligible
                            ? 'bg-emerald-50 border-emerald-200'
                            : 'bg-rose-50 border-rose-200'
                        }`}
                      >
                        <Text
                          className={`text-[11px] font-bold ${
                            eligibility.is_eligible ? 'text-[#159A1D]' : 'text-rose-600'
                          }`}
                        >
                          {eligibility.policy_message}
                        </Text>
                      </View>
                    ) : null}
                  </View>

                  {isOrderDetailsLoading ? (
                    <ActivityIndicator color="#159A1D" className="my-6" />
                  ) : processType === 'return' ? (
                    <>
                      {/* Return Items */}
                      <View className="bg-white rounded-2xl p-3.5 border border-slate-200">
                        <Text className="text-xs font-bold text-slate-700 mb-2">
                          Select Items to Return
                        </Text>
                        {(selectedOrderDetails?.items || []).map((item) => {
                          const vid = Number(item.variant_id || 0);
                          if (!vid) return null;
                          const qty = returnItems[vid] || 0;
                          const maxQty = Number(item.quantity || 0);
                          return (
                            <View
                              key={item.id}
                              className="flex-row items-center justify-between py-2 border-b border-slate-100"
                            >
                              <View className="flex-1 mr-2">
                                <Text className="text-xs font-bold text-slate-800">
                                  {item.item_name}
                                </Text>
                                <Text className="text-[11px] text-slate-500">
                                  Sold: {maxQty} × {sym}
                                  {Number(item.unit_price || 0).toFixed(2)}
                                </Text>
                              </View>
                              <View className="flex-row items-center gap-2">
                                <TouchableOpacity
                                  disabled={qty <= 0}
                                  onPress={() =>
                                    setReturnItems((p) => ({
                                      ...p,
                                      [vid]: Math.max(0, qty - 1),
                                    }))
                                  }
                                  className="w-7 h-7 rounded-lg bg-slate-100 items-center justify-center"
                                >
                                  <Ionicons name="remove" size={14} color="#0F172A" />
                                </TouchableOpacity>
                                <Text className="text-xs font-extrabold w-5 text-center">
                                  {qty}
                                </Text>
                                <TouchableOpacity
                                  disabled={qty >= maxQty}
                                  onPress={() =>
                                    setReturnItems((p) => ({
                                      ...p,
                                      [vid]: Math.min(maxQty, qty + 1),
                                    }))
                                  }
                                  className="w-7 h-7 rounded-lg bg-[#159A1D] items-center justify-center"
                                >
                                  <Ionicons name="add" size={14} color="#FFFFFF" />
                                </TouchableOpacity>
                              </View>
                            </View>
                          );
                        })}
                      </View>

                      {/* Refund Options */}
                      <View className="bg-white rounded-2xl p-3.5 border border-slate-200">
                        <Text className="text-xs font-bold text-slate-700 mb-2">
                          Refund Method
                        </Text>
                        <View className="flex-row flex-wrap gap-2 mb-3">
                          {REFUND_MODES.map((m) => (
                            <TouchableOpacity
                              key={m}
                              onPress={() => setRefundMode(m)}
                              className={`px-3 py-1.5 rounded-xl border ${
                                refundMode === m
                                  ? 'border-[#159A1D] bg-emerald-50'
                                  : 'border-slate-200 bg-white'
                              }`}
                            >
                              <Text
                                className={`text-xs font-bold ${
                                  refundMode === m ? 'text-[#159A1D]' : 'text-slate-600'
                                }`}
                              >
                                {m}
                              </Text>
                            </TouchableOpacity>
                          ))}
                        </View>

                        <Text className="text-xs font-bold text-slate-700 mb-2">Reason</Text>
                        <View className="flex-row flex-wrap gap-1.5 mb-3">
                          {RETURN_REASONS.map((r) => (
                            <TouchableOpacity
                              key={r}
                              onPress={() => setReturnReason(r)}
                              className={`px-2.5 py-1 rounded-full border ${
                                returnReason === r
                                  ? 'border-slate-900 bg-slate-900'
                                  : 'border-slate-200 bg-slate-50'
                              }`}
                            >
                              <Text
                                className={`text-[11px] font-semibold ${
                                  returnReason === r ? 'text-white' : 'text-slate-600'
                                }`}
                              >
                                {r}
                              </Text>
                            </TouchableOpacity>
                          ))}
                        </View>

                        <TextInput
                          value={returnNotes}
                          onChangeText={setReturnNotes}
                          placeholder="Optional notes..."
                          placeholderTextColor="#94A3B8"
                          className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900"
                        />
                      </View>

                      <TouchableOpacity
                        disabled={
                          createReturn.isPending ||
                          returnCalc.selected.length === 0 ||
                          eligibility?.is_eligible === false
                        }
                        onPress={handleSubmitReturn}
                        activeOpacity={0.85}
                        className={`rounded-xl py-3.5 items-center justify-center ${
                          returnCalc.selected.length === 0 || eligibility?.is_eligible === false
                            ? 'bg-slate-300'
                            : 'bg-rose-600'
                        }`}
                      >
                        {createReturn.isPending ? (
                          <ActivityIndicator color="#FFFFFF" />
                        ) : (
                          <Text className="text-xs font-extrabold text-white">
                            Confirm Return & Refund ({sym}
                            {returnCalc.total.toFixed(2)})
                          </Text>
                        )}
                      </TouchableOpacity>
                    </>
                  ) : (
                    <>
                      {/* Exchange: Step A Returned Items */}
                      <View className="bg-white rounded-2xl p-3.5 border border-slate-200">
                        <Text className="text-xs font-bold text-rose-600 uppercase mb-2">
                          Items Being Returned
                        </Text>
                        {(selectedOrderDetails?.items || []).map((item) => {
                          const vid = Number(item.variant_id || 0);
                          if (!vid) return null;
                          const qty = exchangeReturnedItems[vid] || 0;
                          const maxQty = Number(item.quantity || 0);
                          return (
                            <View
                              key={item.id}
                              className="flex-row items-center justify-between py-2 border-b border-slate-100"
                            >
                              <View className="flex-1 mr-2">
                                <Text className="text-xs font-bold text-slate-800">
                                  {item.item_name}
                                </Text>
                                <Text className="text-[11px] text-slate-500">
                                  Max {maxQty} × {sym}
                                  {Number(item.unit_price || 0).toFixed(2)}
                                </Text>
                              </View>
                              <View className="flex-row items-center gap-2">
                                <TouchableOpacity
                                  disabled={qty <= 0}
                                  onPress={() =>
                                    setExchangeReturnedItems((p) => ({
                                      ...p,
                                      [vid]: Math.max(0, qty - 1),
                                    }))
                                  }
                                  className="w-7 h-7 rounded-lg bg-slate-100 items-center justify-center"
                                >
                                  <Ionicons name="remove" size={14} color="#0F172A" />
                                </TouchableOpacity>
                                <Text className="text-xs font-extrabold w-5 text-center">
                                  {qty}
                                </Text>
                                <TouchableOpacity
                                  disabled={qty >= maxQty}
                                  onPress={() =>
                                    setExchangeReturnedItems((p) => ({
                                      ...p,
                                      [vid]: Math.min(maxQty, qty + 1),
                                    }))
                                  }
                                  className="w-7 h-7 rounded-lg bg-rose-600 items-center justify-center"
                                >
                                  <Ionicons name="add" size={14} color="#FFFFFF" />
                                </TouchableOpacity>
                              </View>
                            </View>
                          );
                        })}
                      </View>

                      {/* Exchange: Step B Replacement Items */}
                      <View className="bg-white rounded-2xl p-3.5 border border-slate-200">
                        <Text className="text-xs font-bold text-[#159A1D] uppercase mb-2">
                          Replacement Items
                        </Text>
                        <TextInput
                          value={catalogSearch}
                          onChangeText={setCatalogSearch}
                          placeholder="Search catalog products..."
                          placeholderTextColor="#94A3B8"
                          className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 mb-2.5"
                        />

                        {exchangeReplacementItems.length > 0 && (
                          <View className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-2.5 mb-2.5">
                            {exchangeReplacementItems.map((rep) => (
                              <View
                                key={rep.variant_id}
                                className="flex-row items-center justify-between py-1"
                              >
                                <Text className="text-xs font-bold text-slate-800 flex-1 mr-2">
                                  {rep.item_name}
                                </Text>
                                <View className="flex-row items-center gap-2">
                                  <TouchableOpacity
                                    onPress={() => handleUpdateReplacementQty(rep.variant_id, -1)}
                                    className="w-6 h-6 rounded bg-white border border-slate-200 items-center justify-center"
                                  >
                                    <Ionicons name="remove" size={12} color="#0F172A" />
                                  </TouchableOpacity>
                                  <Text className="text-xs font-bold">{rep.quantity}</Text>
                                  <TouchableOpacity
                                    onPress={() => handleUpdateReplacementQty(rep.variant_id, 1)}
                                    className="w-6 h-6 rounded bg-[#159A1D] items-center justify-center"
                                  >
                                    <Ionicons name="add" size={12} color="#FFFFFF" />
                                  </TouchableOpacity>
                                </View>
                              </View>
                            ))}
                          </View>
                        )}

                        {catalogProducts.slice(0, 5).map((prod) =>
                          (prod.variants || []).slice(0, 2).map((variant) => {
                            const out = Number(variant.stock_quantity || 0) <= 0;
                            return (
                              <TouchableOpacity
                                key={variant.id}
                                disabled={out}
                                onPress={() => handleAddReplacementVariant(prod, variant)}
                                className={`flex-row items-center justify-between py-2 border-b border-slate-100 ${
                                  out ? 'opacity-40' : ''
                                }`}
                              >
                                <View className="flex-1 mr-2">
                                  <Text className="text-xs font-semibold text-slate-800">
                                    {prod.name} — {variant.title || 'Standard'}
                                  </Text>
                                  <Text className="text-[10px] text-slate-500">
                                    Stock: {variant.stock_quantity}
                                  </Text>
                                </View>
                                <Text className="text-xs font-bold text-[#159A1D]">
                                  +{sym}
                                  {Number(variant.selling_price || 0).toFixed(2)}
                                </Text>
                              </TouchableOpacity>
                            );
                          })
                        )}
                      </View>

                      {/* Exchange Summary & Payment */}
                      <View className="bg-white rounded-2xl p-3.5 border border-slate-200">
                        <View className="flex-row justify-between mb-1">
                          <Text className="text-xs text-slate-500">Returned Credit</Text>
                          <Text className="text-xs font-bold text-rose-600">
                            -{sym}
                            {exchangeCalc.returnedTotal.toFixed(2)}
                          </Text>
                        </View>
                        <View className="flex-row justify-between mb-2">
                          <Text className="text-xs text-slate-500">Replacement Total</Text>
                          <Text className="text-xs font-bold text-slate-900">
                            {sym}
                            {exchangeCalc.replacementTotal.toFixed(2)}
                          </Text>
                        </View>
                        <View className="flex-row justify-between pt-2 border-t border-slate-100 mb-3">
                          <Text className="text-xs font-extrabold text-slate-900">
                            {exchangeCalc.diff >= 0 ? 'Customer Pays' : 'Refund Difference'}
                          </Text>
                          <Text className="text-sm font-black text-[#159A1D]">
                            {sym}
                            {Math.abs(exchangeCalc.diff).toFixed(2)}
                          </Text>
                        </View>

                        <View className="flex-row flex-wrap gap-2 mb-2.5">
                          {EXCHANGE_MODES.map((m) => (
                            <TouchableOpacity
                              key={m}
                              onPress={() => setExchangePaymentMode(m)}
                              className={`px-3 py-1.5 rounded-xl border ${
                                exchangePaymentMode === m
                                  ? 'border-blue-600 bg-blue-50'
                                  : 'border-slate-200 bg-white'
                              }`}
                            >
                              <Text
                                className={`text-xs font-bold ${
                                  exchangePaymentMode === m ? 'text-blue-600' : 'text-slate-600'
                                }`}
                              >
                                {m}
                              </Text>
                            </TouchableOpacity>
                          ))}
                        </View>

                        <TextInput
                          value={exchangeNotes}
                          onChangeText={setExchangeNotes}
                          placeholder="Optional exchange notes..."
                          placeholderTextColor="#94A3B8"
                          className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900"
                        />
                      </View>

                      <TouchableOpacity
                        disabled={
                          createExchange.isPending ||
                          exchangeCalc.returnedList.length === 0 ||
                          exchangeReplacementItems.length === 0 ||
                          eligibility?.is_eligible === false
                        }
                        onPress={handleSubmitExchange}
                        activeOpacity={0.85}
                        className={`rounded-xl py-3.5 items-center justify-center ${
                          exchangeCalc.returnedList.length === 0 ||
                          exchangeReplacementItems.length === 0 ||
                          eligibility?.is_eligible === false
                            ? 'bg-slate-300'
                            : 'bg-blue-600'
                        }`}
                      >
                        {createExchange.isPending ? (
                          <ActivityIndicator color="#FFFFFF" />
                        ) : (
                          <Text className="text-xs font-extrabold text-white">
                            Complete Exchange
                          </Text>
                        )}
                      </TouchableOpacity>
                    </>
                  )}
                </View>
              )}
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Date Picker for Filter */}
      {pickerTarget && (
        <View
          className={
            Platform.OS === 'ios'
              ? 'absolute bottom-0 left-0 right-0 bg-white p-5 rounded-t-3xl shadow-xl z-50 border-t border-slate-200'
              : ''
          }
        >
          {Platform.OS === 'ios' && (
            <View className="flex-row justify-between items-center mb-3">
              <Text className="text-base font-bold text-slate-900">
                Select {pickerTarget === 'start' ? 'From' : 'To'} Date
              </Text>
              <TouchableOpacity onPress={() => setPickerTarget(null)}>
                <Text className="text-sm font-bold text-[#159A1D]">Done</Text>
              </TouchableOpacity>
            </View>
          )}
          <DateTimePicker
            value={pickerTarget === 'start' ? customStartDate : customEndDate}
            mode="date"
            display={Platform.OS === 'ios' ? 'spinner' : 'default'}
            maximumDate={new Date()}
            onChange={(_event, selectedDate) => {
              if (Platform.OS !== 'ios') {
                setPickerTarget(null);
              }
              if (selectedDate) {
                if (pickerTarget === 'start') {
                  setCustomStartDate(selectedDate);
                } else {
                  setCustomEndDate(selectedDate);
                }
              }
            }}
          />
        </View>
      )}
    </View>
  );
}
