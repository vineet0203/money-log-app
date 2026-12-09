import React, { useState, useCallback } from 'react';
import {
  View,
  FlatList,
  Text,
  ActivityIndicator,
  RefreshControl,
  TouchableOpacity,
  ScrollView,
  Alert,
} from 'react-native';
import { useFocusEffect, router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import Toast from 'react-native-toast-message';
import { formatDate, formatShortDate } from '../../utils/date';
import SearchBar from '../../components/common/SearchBar';
import {
  BillListItem,
  BillListTab,
  useBillStats,
  useBillsList,
  useBillsListInfinite,
  useSkipOccurrence,
} from '../../api/subscriptions';
import {
  BillerFormModal,
  billItemToPayTarget,
  PayBillModal,
  PayTarget,
  SelectUpcomingBillModal,
} from '../../components/bills/BillerModals';
import { PaymentCalendarCard } from '../../components/bills/PaymentCalendarCard';

const FILTER_TABS: { id: BillListTab; label: string }[] = [
  { id: 'all', label: 'All Bills' },
  { id: 'due_soon', label: 'Due Soon' },
  { id: 'scheduled', label: 'Scheduled' },
  { id: 'paid', label: 'Paid' },
  { id: 'overdue', label: 'Overdue' },
  { id: 'billers', label: 'Billers' },
];

const STATUS_BADGE: Record<
  BillListItem['status'],
  { bg: string; text: string }
> = {
  Paid: { bg: 'bg-emerald-50', text: 'text-emerald-700' },
  Overdue: { bg: 'bg-rose-50', text: 'text-rose-600' },
  Due: { bg: 'bg-amber-50', text: 'text-amber-700' },
  Scheduled: { bg: 'bg-blue-50', text: 'text-blue-700' },
};

export default function BillsPaymentsTabScreen() {
  const [activeTab, setActiveTab] = useState<BillListTab>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [isAddBillerOpen, setIsAddBillerOpen] = useState(false);
  const [selectModalMode, setSelectModalMode] = useState<'pay' | 'transaction' | null>(null);
  const [showCalendar, setShowCalendar] = useState(false);
  const [payTarget, setPayTarget] = useState<PayTarget | null>(null);

  const {
    data: billStats,
    isLoading: isStatsLoading,
    refetch: refetchStats,
  } = useBillStats();

  const {
    data: billsPages,
    isLoading: isListLoading,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    refetch: refetchList,
    isRefetching,
  } = useBillsListInfinite(activeTab, 15, undefined, searchQuery);

  const { data: upcomingBillsData, isLoading: isUpcomingLoading } = useBillsList(
    'all',
    1,
    50,
    undefined,
    ''
  );

  const skipOccurrence = useSkipOccurrence();

  useFocusEffect(
    useCallback(() => {
      refetchStats();
      refetchList();
    }, [refetchStats, refetchList])
  );

  const onRefresh = useCallback(() => {
    refetchStats();
    refetchList();
  }, [refetchStats, refetchList]);

  const bills = billsPages?.pages.flatMap((page) => page.data) ?? [];
  const tabCounts = billsPages?.pages[0]?.tabCounts;

  const handleSkip = (item: BillListItem) => {
    if (!item.recurring_id) return;
    Alert.alert(
      'Skip Bill Occurrence',
      `Skip "${item.name}" due ${formatDate(item.due_date)}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Skip',
          style: 'destructive',
          onPress: async () => {
            try {
              await skipOccurrence.mutateAsync({
                subscriptionId: item.recurring_id!,
                occurrenceId: item.id,
              });
              Toast.show({ type: 'success', text1: 'Bill occurrence skipped' });
            } catch (err: any) {
              Toast.show({
                type: 'error',
                text1: err?.response?.data?.error || 'Failed to skip bill',
              });
            }
          },
        },
      ]
    );
  };

  const renderHeader = () => (
    <View className="px-4 pt-3 pb-2">
      {/* 2x2 Summary Stats */}
      <View className="flex-row gap-3 mb-3">
        <View className="flex-1 bg-white rounded-2xl p-3.5 border border-slate-100">
          <Text className="text-[11px] font-bold text-slate-400 uppercase">Monthly Bills</Text>
          <Text className="text-lg font-black text-slate-900 mt-1">
            ${Number(billStats?.monthlyBills?.amount || 0).toFixed(2)}
          </Text>
          <Text className="text-[11px] text-slate-500 mt-0.5">
            {billStats?.monthlyBills?.count ?? 0} total this month
          </Text>
        </View>
        <View className="flex-1 bg-white rounded-2xl p-3.5 border border-slate-100">
          <Text className="text-[11px] font-bold text-slate-400 uppercase">Remaining</Text>
          <Text className="text-lg font-black text-amber-600 mt-1">
            ${Number(billStats?.remainingToPay?.amount || 0).toFixed(2)}
          </Text>
          <Text className="text-[11px] text-slate-500 mt-0.5">
            {billStats?.remainingToPay?.count ?? 0} unpaid
          </Text>
        </View>
      </View>

      <View className="flex-row gap-3 mb-4">
        <View className="flex-1 bg-white rounded-2xl p-3.5 border border-slate-100">
          <Text className="text-[11px] font-bold text-slate-400 uppercase">Paid This Month</Text>
          <Text className="text-lg font-black text-[#159A1D] mt-1">
            ${Number(billStats?.paidThisMonth?.amount || 0).toFixed(2)}
          </Text>
          <Text className="text-[11px] text-slate-500 mt-0.5">
            {billStats?.paidThisMonth?.count ?? 0} paid
          </Text>
        </View>
        <View className="flex-1 bg-white rounded-2xl p-3.5 border border-slate-100">
          <Text className="text-[11px] font-bold text-slate-400 uppercase">Next Due</Text>
          {billStats?.nextDue ? (
            <>
              <Text className="text-sm font-extrabold text-slate-900 mt-1" numberOfLines={1}>
                {billStats.nextDue.name}
              </Text>
              <Text className="text-[11px] text-slate-500 mt-0.5">
                ${Number(billStats.nextDue.amount || 0).toFixed(2)} •{' '}
                {formatShortDate(billStats.nextDue.due_date)}
              </Text>
            </>
          ) : (
            <Text className="text-sm font-bold text-emerald-600 mt-2">All Caught Up</Text>
          )}
        </View>
      </View>

      {/* Quick Actions (4 web actions + Billers Manager + Calendar toggle) */}
      <View className="bg-white rounded-2xl p-3 border border-slate-100 mb-3">
        <View className="flex-row items-center justify-between mb-2.5 px-1">
          <Text className="text-xs font-extrabold text-slate-700">Quick Actions</Text>
          <View className="flex-row items-center gap-2">
            <TouchableOpacity
              onPress={() => setShowCalendar((prev) => !prev)}
              className={`flex-row items-center gap-1 px-2.5 py-1 rounded-lg border ${
                showCalendar ? 'bg-emerald-50 border-emerald-200' : 'bg-slate-50 border-slate-200'
              }`}
            >
              <Ionicons
                name="calendar-outline"
                size={13}
                color={showCalendar ? '#159A1D' : '#475569'}
              />
              <Text
                className={`text-[11px] font-bold ${
                  showCalendar ? 'text-[#159A1D]' : 'text-slate-600'
                }`}
              >
                {showCalendar ? 'Hide Calendar' : 'Calendar'}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => router.push('/billers' as any)}
              className="flex-row items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200"
            >
              <Ionicons name="business-outline" size={13} color="#475569" />
              <Text className="text-[11px] font-bold text-slate-600">Manage Billers</Text>
            </TouchableOpacity>
          </View>
        </View>
        <View className="flex-row gap-2">
          <TouchableOpacity
            onPress={() => setSelectModalMode('pay')}
            className="flex-1 items-center py-2 px-1 rounded-xl bg-slate-50"
          >
            <Ionicons name="card-outline" size={18} color="#159A1D" />
            <Text className="text-[10px] font-bold text-slate-700 mt-1 text-center">Pay Bill</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => setIsAddBillerOpen(true)}
            className="flex-1 items-center py-2 px-1 rounded-xl bg-slate-50"
          >
            <Ionicons name="business-outline" size={18} color="#159A1D" />
            <Text className="text-[10px] font-bold text-slate-700 mt-1 text-center">Add Biller</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => setSelectModalMode('transaction')}
            className="flex-1 items-center py-2 px-1 rounded-xl bg-slate-50"
          >
            <Ionicons name="add-circle-outline" size={18} color="#0F172A" />
            <Text className="text-[10px] font-bold text-slate-700 mt-1 text-center">Add Tx</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => router.push('/add')}
            className="flex-1 items-center py-2 px-1 rounded-xl bg-slate-50"
          >
            <Ionicons name="scan-outline" size={18} color="#159A1D" />
            <Text className="text-[10px] font-bold text-slate-700 mt-1 text-center">Scan Bill</Text>
          </TouchableOpacity>
        </View>
      </View>

      {showCalendar && <PaymentCalendarCard />}

      {/* Search */}
      <View className="mb-3">
        <SearchBar
          onSearch={setSearchQuery}
          placeholder="Search bills & billers..."
        />
      </View>

      {/* Filter Tabs */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} className="mb-1">
        <View className="flex-row gap-2">
          {FILTER_TABS.map((tab) => {
            const active = activeTab === tab.id;
            const count = tabCounts?.[tab.id] ?? 0;
            return (
              <TouchableOpacity
                key={tab.id}
                onPress={() => setActiveTab(tab.id)}
                className={`flex-row items-center gap-1.5 px-3.5 py-2 rounded-full border ${
                  active
                    ? 'bg-[#159A1D] border-[#159A1D]'
                    : 'bg-white border-slate-200'
                }`}
              >
                <Text
                  className={`text-xs font-bold ${
                    active ? 'text-white' : 'text-slate-600'
                  }`}
                >
                  {tab.label}
                </Text>
                <View
                  className={`px-1.5 py-0.5 rounded-full ${
                    active ? 'bg-white/20' : 'bg-slate-100'
                  }`}
                >
                  <Text
                    className={`text-[10px] font-bold ${
                      active ? 'text-white' : 'text-slate-600'
                    }`}
                  >
                    {count}
                  </Text>
                </View>
              </TouchableOpacity>
            );
          })}
        </View>
      </ScrollView>
    </View>
  );

  const renderItem = ({ item }: { item: BillListItem }) => {
    const isBiller = item.item_type === 'biller';
    const badge = isBiller
      ? { bg: 'bg-slate-100', text: 'text-slate-700' }
      : STATUS_BADGE[item.status] || STATUS_BADGE.Due;
    const color = item.category_color || '#159A1D';

    const handlePressRow = () => {
      if (isBiller) {
        router.push(`/biller/${item.id}` as any);
      } else if (item.recurring_id) {
        router.push(`/subscription/${item.recurring_id}`);
      }
    };

    return (
      <TouchableOpacity
        onPress={handlePressRow}
        activeOpacity={0.75}
        className="mx-4 mb-2.5 bg-white rounded-2xl p-4 border border-slate-100"
      >
        <View className="flex-row items-center justify-between">
          <View className="flex-row items-center flex-1 mr-3">
            <View
              className="w-10 h-10 rounded-xl items-center justify-center mr-3"
              style={{ backgroundColor: `${color}18` }}
            >
              <Ionicons
                name={isBiller ? 'business-outline' : 'receipt-outline'}
                size={20}
                color={color}
              />
            </View>
            <View className="flex-1">
              <Text className="text-sm font-bold text-slate-900" numberOfLines={1}>
                {item.name}
              </Text>
              <Text className="text-xs text-slate-500 mt-0.5" numberOfLines={1}>
                {isBiller
                  ? item.account_number
                    ? `Biller • Acct ${item.account_number}`
                    : 'Biller / Vendor'
                  : `${item.frequency?.replace('_', ' ') || 'Monthly'} • Due ${formatShortDate(
                      item.due_date
                    )}`}
              </Text>
            </View>
          </View>

          <View className="items-end">
            <Text className="text-base font-black text-slate-900">
              ${Number(item.amount || 0).toFixed(2)}
            </Text>
            <View className={`mt-1 px-2 py-0.5 rounded-full ${badge.bg}`}>
              <Text className={`text-[10px] font-bold ${badge.text}`}>
                {isBiller ? 'Biller' : item.status}
              </Text>
            </View>
          </View>
        </View>

        {/* Action buttons */}
        {isBiller || item.status !== 'Paid' ? (
          <View className="flex-row items-center justify-end gap-2 mt-3 pt-2.5 border-t border-slate-100">
            {!isBiller && item.status !== 'Paid' && (
              <TouchableOpacity
                onPress={() => handleSkip(item)}
                className="px-3 py-1.5 rounded-lg bg-slate-100"
              >
                <Text className="text-xs font-semibold text-slate-600">Skip</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity
              onPress={() => setPayTarget(billItemToPayTarget(item))}
              className="px-3.5 py-1.5 rounded-lg bg-[#159A1D]"
            >
              <Text className="text-xs font-bold text-white">Pay Now</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View className="flex-row items-center justify-end gap-2 mt-3 pt-2.5 border-t border-slate-100">
            <TouchableOpacity
              onPress={() => {
                if (item.transaction_id) {
                  router.push(`/transaction/${item.transaction_id}`);
                } else if (item.recurring_id) {
                  router.push(`/subscription/${item.recurring_id}`);
                }
              }}
              className="px-3.5 py-1.5 rounded-lg bg-slate-100"
            >
              <Text className="text-xs font-bold text-slate-700">View</Text>
            </TouchableOpacity>
          </View>
        )}
      </TouchableOpacity>
    );
  };

  return (
    <View className="flex-1 bg-slate-50">
      <FlatList
        data={bills}
        keyExtractor={(item) => `${item.item_type || 'occurrence'}-${item.id}`}
        renderItem={renderItem}
        ListHeaderComponent={renderHeader}
        onEndReached={() => {
          if (hasNextPage && !isFetchingNextPage) {
            fetchNextPage();
          }
        }}
        onEndReachedThreshold={0.4}
        ListFooterComponent={
          isFetchingNextPage ? (
            <View className="py-4 items-center">
              <ActivityIndicator size="small" color="#159A1D" />
            </View>
          ) : null
        }
        refreshControl={
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={onRefresh}
            tintColor="#159A1D"
          />
        }
        contentContainerStyle={{ paddingBottom: 28 }}
        ListEmptyComponent={
          isListLoading || isStatsLoading ? (
            <View className="py-16 items-center">
              <ActivityIndicator size="large" color="#159A1D" />
            </View>
          ) : (
            <View className="py-14 px-6 items-center">
              <Ionicons name="receipt-outline" size={44} color="#CBD5E1" />
              <Text className="text-sm font-bold text-slate-700 mt-3">
                No bills or billers found
              </Text>
              <Text className="text-xs text-slate-400 text-center mt-1">
                Add a biller or recurring subscription to track and pay bills here.
              </Text>
            </View>
          )
        }
      />

      <BillerFormModal
        visible={isAddBillerOpen}
        onClose={() => setIsAddBillerOpen(false)}
      />
      <SelectUpcomingBillModal
        visible={selectModalMode !== null}
        onClose={() => setSelectModalMode(null)}
        bills={upcomingBillsData?.data ?? []}
        isLoading={isUpcomingLoading}
        mode={selectModalMode || 'pay'}
        onSelectBill={(bill) => setPayTarget(billItemToPayTarget(bill))}
        onNewTransaction={() => router.push('/add')}
      />
      <PayBillModal target={payTarget} onClose={() => setPayTarget(null)} />
    </View>
  );
}
