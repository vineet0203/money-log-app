import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Modal,
  ScrollView,
  Platform,
} from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import dayjs from 'dayjs';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { WebView } from 'react-native-webview';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import Toast from 'react-native-toast-message';
import Header from '../components/common/Header';
import SearchBar from '../components/common/SearchBar';
import { formatDate } from '../utils/date';
import { openWhatsAppWithMessage } from '../utils/whatsapp';
import { buildReceiptShareMessage } from '../utils/receiptShareText';
import {
  PosOrder,
  createReceiptShareLink,
  setPendingReturnIntent,
  useMarkPosOrderPaid,
  usePosOrderDetails,
  usePosOrderReceiptHtml,
  usePosOrdersInfinite,
  usePosSettings,
} from '../api/pos';

const STATUS_BADGE: Record<string, { bg: string; text: string; label: string }> = {
  pending: { bg: 'bg-amber-50', text: 'text-amber-700', label: 'Pending' },
  completed: { bg: 'bg-emerald-50', text: 'text-[#159A1D]', label: 'Completed' },
  refunded: { bg: 'bg-rose-50', text: 'text-rose-600', label: 'Refunded' },
  partially_refunded: { bg: 'bg-amber-50', text: 'text-amber-700', label: 'Part Refund' },
  exchanged: { bg: 'bg-blue-50', text: 'text-blue-600', label: 'Exchanged' },
  voided: { bg: 'bg-slate-100', text: 'text-slate-500', label: 'Voided' },
};

type DatePreset = 'all' | 'today' | '7days' | 'this_month' | 'custom';

export default function SalesHistoryScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [datePreset, setDatePreset] = useState<DatePreset>('all');
  const [customStartDate, setCustomStartDate] = useState<Date>(() => dayjs().startOf('month').toDate());
  const [customEndDate, setCustomEndDate] = useState<Date>(() => new Date());
  const [pickerTarget, setPickerTarget] = useState<'start' | 'end' | null>(null);
  const [selectedOrderId, setSelectedOrderId] = useState<number | null>(null);
  const [markPaidTender, setMarkPaidTender] = useState<'Cash' | 'Card' | 'UPI'>('Cash');
  const [isExporting, setIsExporting] = useState<'download' | 'share' | null>(null);
  const markOrderPaid = useMarkPosOrderPaid();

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

  const { data: posSettings } = usePosSettings();
  const {
    data: ordersPages,
    isLoading,
    isRefetching,
    refetch,
    hasNextPage,
    fetchNextPage,
    isFetchingNextPage,
  } = usePosOrdersInfinite({
    search: debouncedSearch || undefined,
    start_date: startDateStr,
    end_date: endDateStr,
    limit: 15,
  });

  const { data: orderDetails, isLoading: isLoadingDetails } =
    usePosOrderDetails(selectedOrderId);
  const { data: receiptHtml, isLoading: isLoadingReceiptHtml } =
    usePosOrderReceiptHtml(selectedOrderId);

  const orders = useMemo(() => {
    const pages = ordersPages?.pages || [];
    const merged = pages.flatMap((p) => p.data || []);
    const seen = new Set<number>();
    return merged.filter((o) => {
      if (seen.has(o.id)) return false;
      seen.add(o.id);
      return true;
    });
  }, [ordersPages]);

  const handleDownloadPdf = async () => {
    if (!receiptHtml || isExporting) return;
    setIsExporting('download');
    try {
      await Print.printAsync({ html: receiptHtml });
    } catch (err: any) {
      Toast.show({
        type: 'error',
        text1: err?.message || 'Failed to print or save PDF',
      });
    } finally {
      setIsExporting(null);
    }
  };

  const handleSharePdf = async () => {
    if (!receiptHtml || isExporting) return;
    setIsExporting('share');
    try {
      const { uri } = await Print.printToFileAsync({ html: receiptHtml });
      const canShare = await Sharing.isAvailableAsync();
      if (!canShare) {
        Toast.show({ type: 'error', text1: 'Sharing is not available on this device' });
        return;
      }
      await Sharing.shareAsync(uri, {
        mimeType: 'application/pdf',
        UTI: 'com.adobe.pdf',
        dialogTitle: `Share Receipt ${orderDetails?.order_number || ''}`,
      });
    } catch (err: any) {
      Toast.show({
        type: 'error',
        text1: err?.message || 'Failed to share receipt PDF',
      });
    } finally {
      setIsExporting(null);
    }
  };

  const handleShareWhatsApp = async () => {
    if (!orderDetails?.customer_phone?.trim()) return;
    const sym =
      orderDetails.receipt_config?.currencySymbol || posSettings?.currencySymbol || '$';
    const storeName =
      orderDetails.receipt_config?.storeName || posSettings?.storeName || 'moneylog POS';
    const link = await createReceiptShareLink(orderDetails.id);
    const message = buildReceiptShareMessage({
      storeName,
      orderNumber: orderDetails.order_number,
      date: orderDetails.created_at || orderDetails.order_date,
      customerName: orderDetails.customer_name || 'Walk-in Customer',
      paymentMode:
        orderDetails.payments?.[0]?.payment_mode || orderDetails.payment_mode || 'Cash',
      items: (orderDetails.items || []).map((it) => ({
        name: it.item_name,
        qty: Number(it.quantity),
        unitPrice: Number(it.unit_price || 0),
        total: Number(it.total_amount || 0),
      })),
      currencySymbol: sym,
      subtotal: Number(orderDetails.subtotal || 0),
      discount: Number(orderDetails.discount_total || 0),
      tax: Number(orderDetails.tax_total || 0),
      total: Number(orderDetails.grand_total || 0),
      totalLabel: orderDetails.status === 'pending' ? 'Total Payable' : 'Total Paid',
      link: link?.pdfUrl,
    });

    const opened = await openWhatsAppWithMessage(orderDetails.customer_phone, message);
    if (!opened) {
      Toast.show({ type: 'error', text1: 'Could not open WhatsApp' });
    }
  };

  return (
    <View className="flex-1 bg-slate-50">
      <Header title="Sales History" showBack={true} />

      <View className="px-4 pt-3 pb-3 bg-white border-b border-slate-100">
        <SearchBar
          onSearch={(q) => setDebouncedSearch(q.trim())}
          debounceMs={300}
          placeholder="Search order #, customer, phone, or email..."
        />

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          className="mt-2.5"
        >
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
                    active
                      ? 'bg-[#159A1D] border-[#159A1D]'
                      : 'bg-slate-50 border-slate-200'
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
                    className={`text-xs font-bold ${
                      active ? 'text-white' : 'text-slate-600'
                    }`}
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

      {isLoading && orders.length === 0 ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color="#159A1D" />
        </View>
      ) : (
        <FlatList
          data={orders}
          keyExtractor={(item: PosOrder) => String(item.id)}
          contentContainerStyle={{ padding: 16, paddingBottom: 32 }}
          refreshControl={
            <RefreshControl
              refreshing={isRefetching && !isLoading}
              onRefresh={refetch}
              tintColor="#159A1D"
            />
          }
          onEndReached={() => {
            if (hasNextPage && !isFetchingNextPage) {
              fetchNextPage();
            }
          }}
          onEndReachedThreshold={0.4}
          ListEmptyComponent={
            <View className="bg-white rounded-2xl border border-slate-100 p-8 items-center mt-4">
              <Ionicons name="receipt-outline" size={32} color="#94A3B8" />
              <Text className="text-sm font-bold text-slate-700 mt-3">
                No sales orders yet
              </Text>
              <Text className="text-xs text-slate-400 text-center mt-1">
                {debouncedSearch
                  ? 'Try a different order number or customer search.'
                  : 'Completed POS sales will appear here.'}
              </Text>
            </View>
          }
          ListFooterComponent={
            isFetchingNextPage ? (
              <ActivityIndicator color="#159A1D" className="my-4" />
            ) : null
          }
          renderItem={({ item }) => {
            const badge = STATUS_BADGE[item.status] || STATUS_BADGE.completed;
            const sym = posSettings?.currencySymbol || '$';
            return (
              <TouchableOpacity
                activeOpacity={0.8}
                onPress={() => setSelectedOrderId(item.id)}
                className="bg-white rounded-2xl border border-slate-100 p-4 mb-3 shadow-sm shadow-slate-100"
              >
                <View className="flex-row items-start justify-between">
                  <View className="flex-1 mr-3">
                    <View className="flex-row items-center gap-2">
                      <Text className="text-sm font-extrabold text-slate-900">
                        {item.order_number}
                      </Text>
                      <View className={`px-2 py-0.5 rounded-full ${badge.bg}`}>
                        <Text className={`text-[10px] font-bold ${badge.text}`}>
                          {badge.label}
                        </Text>
                      </View>
                    </View>

                    <Text className="text-xs font-semibold text-slate-700 mt-1" numberOfLines={1}>
                      {item.customer_name || 'Walk-in Customer'}
                    </Text>

                    {(item.customer_phone || item.customer_email) && (
                      <Text className="text-[11px] text-slate-400 mt-0.5" numberOfLines={1}>
                        {[item.customer_phone, item.customer_email].filter(Boolean).join(' • ')}
                      </Text>
                    )}

                    <Text className="text-[11px] text-slate-400 mt-1">
                      {formatDate(item.order_date || item.created_at)} •{' '}
                      {item.payment_mode || 'Cash'}
                      {item.total_units ? ` • ${item.total_units} items` : ''}
                    </Text>
                  </View>

                  <View className="items-end">
                    <Text className="text-base font-black text-slate-900">
                      {sym}
                      {Number(item.grand_total || 0).toFixed(2)}
                    </Text>
                    <View className="flex-row items-center gap-1 mt-2">
                      <Ionicons name="receipt-outline" size={13} color="#159A1D" />
                      <Text className="text-[11px] font-bold text-[#159A1D]">
                        View Receipt
                      </Text>
                    </View>
                  </View>
                </View>
              </TouchableOpacity>
            );
          }}
        />
      )}

      {/* Receipt Preview Modal (Backend HTML via WebView + PDF Download & Share) */}
      <Modal
        visible={Boolean(selectedOrderId)}
        animationType="slide"
        transparent
        onRequestClose={() => setSelectedOrderId(null)}
      >
        <View className="flex-1 justify-end bg-slate-900/50">
          <View
            className="bg-slate-50 rounded-t-3xl px-4 pt-4 h-[90%]"
            style={{ paddingBottom: Math.max(insets.bottom, 16) + 8 }}
          >
            <View className="flex-row items-center justify-between mb-3 px-1">
              <Text className="text-lg font-extrabold text-slate-900">
                Receipt {orderDetails?.order_number || ''}
              </Text>
              <TouchableOpacity
                onPress={() => setSelectedOrderId(null)}
                className="p-1.5 rounded-full bg-white border border-slate-200"
              >
                <Ionicons name="close" size={18} color="#0F172A" />
              </TouchableOpacity>
            </View>

            <View className="flex-1 rounded-2xl overflow-hidden bg-transparent">
              {isLoadingDetails || isLoadingReceiptHtml || !receiptHtml ? (
                <View className="flex-1 items-center justify-center">
                  <ActivityIndicator size="large" color="#159A1D" />
                </View>
              ) : (
                <WebView
                  originWhitelist={['*']}
                  source={{ html: receiptHtml }}
                  style={{ flex: 1, backgroundColor: 'transparent' }}
                  showsVerticalScrollIndicator={false}
                />
              )}
            </View>

            {/* Pending Payment Action Bar */}
            {orderDetails?.status === 'pending' && (
              <View className="mt-3 p-3 rounded-2xl bg-amber-50 border border-amber-200">
                <View className="flex-row items-center justify-between mb-2">
                  <Text className="text-xs font-extrabold text-amber-900">
                    Payment Pending
                  </Text>
                  <View className="flex-row gap-1.5">
                    {(['Cash', 'Card', 'UPI'] as const).map((mode) => (
                      <TouchableOpacity
                        key={mode}
                        onPress={() => setMarkPaidTender(mode)}
                        className={`px-2.5 py-1 rounded-lg border ${
                          markPaidTender === mode
                            ? 'bg-amber-600 border-amber-600'
                            : 'bg-white border-amber-200'
                        }`}
                      >
                        <Text
                          className={`text-[11px] font-bold ${
                            markPaidTender === mode ? 'text-white' : 'text-amber-800'
                          }`}
                        >
                          {mode}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>
                <TouchableOpacity
                  disabled={markOrderPaid.isPending}
                  onPress={async () => {
                    if (!selectedOrderId) return;
                    try {
                      await markOrderPaid.mutateAsync({
                        id: selectedOrderId,
                        payment_mode: markPaidTender,
                        payment_amount: Number(orderDetails.grand_total || 0),
                      });
                      Toast.show({
                        type: 'success',
                        text1: `Order ${orderDetails.order_number} marked as paid!`,
                      });
                    } catch {
                      Toast.show({
                        type: 'error',
                        text1: 'Failed to mark order as paid',
                      });
                    }
                  }}
                  activeOpacity={0.85}
                  className="bg-[#159A1D] rounded-xl py-2.5 items-center justify-center"
                >
                  {markOrderPaid.isPending ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <Text className="text-xs font-extrabold text-white">
                      Mark as Paid ({markPaidTender})
                    </Text>
                  )}
                </TouchableOpacity>
              </View>
            )}

            {orderDetails &&
              orderDetails.status !== 'pending' &&
              orderDetails.status !== 'refunded' &&
              orderDetails.status !== 'voided' && (
                <View className="flex-row items-center gap-2 mt-3">
                  <TouchableOpacity
                    onPress={() => {
                      const id = orderDetails.id;
                      setSelectedOrderId(null);
                      setPendingReturnIntent({ orderId: id, mode: 'return' });
                      router.push('/returns' as any);
                    }}
                    activeOpacity={0.85}
                    className="flex-1 bg-rose-50 border border-rose-200 rounded-xl py-2.5 flex-row items-center justify-center gap-1.5"
                  >
                    <Ionicons name="return-up-back-outline" size={15} color="#E11D48" />
                    <Text className="text-xs font-bold text-rose-600">Return</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => {
                      const id = orderDetails.id;
                      setSelectedOrderId(null);
                      setPendingReturnIntent({ orderId: id, mode: 'exchange' });
                      router.push('/returns' as any);
                    }}
                    activeOpacity={0.85}
                    className="flex-1 bg-blue-50 border border-blue-200 rounded-xl py-2.5 flex-row items-center justify-center gap-1.5"
                  >
                    <Ionicons name="swap-horizontal-outline" size={15} color="#2563EB" />
                    <Text className="text-xs font-bold text-blue-600">Exchange</Text>
                  </TouchableOpacity>
                </View>
              )}

            {/* Download / Share PDF / WhatsApp Actions */}
            <View className="flex-row items-center gap-2 pt-3 border-t border-slate-200 mt-3">
              <TouchableOpacity
                disabled={!receiptHtml || Boolean(isExporting)}
                onPress={handleDownloadPdf}
                activeOpacity={0.85}
                className="flex-1 bg-white border border-slate-200 rounded-xl py-3 flex-row items-center justify-center gap-1.5"
              >
                {isExporting === 'download' ? (
                  <ActivityIndicator size="small" color="#0F172A" />
                ) : (
                  <>
                    <Ionicons name="download-outline" size={16} color="#0F172A" />
                    <Text className="text-xs font-bold text-slate-800">Download</Text>
                  </>
                )}
              </TouchableOpacity>

              <TouchableOpacity
                disabled={!receiptHtml || Boolean(isExporting)}
                onPress={handleSharePdf}
                activeOpacity={0.85}
                className="flex-1 bg-slate-900 rounded-xl py-3 flex-row items-center justify-center gap-1.5"
              >
                {isExporting === 'share' ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <>
                    <Ionicons name="share-outline" size={16} color="#FFFFFF" />
                    <Text className="text-xs font-bold text-white">Share PDF</Text>
                  </>
                )}
              </TouchableOpacity>

              {Boolean(orderDetails?.customer_phone?.trim()) && (
                <TouchableOpacity
                  onPress={handleShareWhatsApp}
                  activeOpacity={0.85}
                  className="flex-1 bg-[#159A1D] rounded-xl py-3 flex-row items-center justify-center gap-1.5"
                >
                  <Ionicons name="logo-whatsapp" size={16} color="#FFFFFF" />
                  <Text className="text-xs font-bold text-white">WhatsApp</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        </View>
      </Modal>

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
