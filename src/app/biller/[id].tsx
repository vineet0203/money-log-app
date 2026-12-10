import React, { useState } from 'react';
import {
  View,
  ScrollView,
  Text,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import Header from '../../components/common/Header';
import { formatDate } from '../../utils/date';
import { useBillerDetails } from '../../api/billers';
import {
  BillerFormModal,
  PayBillModal,
  PayTarget,
} from '../../components/bills/BillerModals';

export default function BillerDetailsScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, isLoading, refetch, isRefetching } = useBillerDetails(id || '');

  const [isEditOpen, setIsEditOpen] = useState(false);
  const [payTarget, setPayTarget] = useState<PayTarget | null>(null);

  const biller = data?.biller;
  const stats = data?.stats;
  const transactions = data?.transactions ?? [];

  return (
    <View className="flex-1 bg-slate-50">
      <Header
        title={biller?.name || 'Biller Details'}
        showBack
        rightIcon={biller ? 'create-outline' : undefined}
        onRightPress={biller ? () => setIsEditOpen(true) : undefined}
      />

      {isLoading && !biller ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color="#159A1D" />
        </View>
      ) : !biller ? (
        <View className="flex-1 items-center justify-center px-6">
          <Text className="text-sm font-bold text-slate-700">Biller not found</Text>
        </View>
      ) : (
        <ScrollView
          className="flex-1 px-4 pt-4"
          refreshControl={
            <RefreshControl
              refreshing={isRefetching}
              onRefresh={refetch}
              tintColor="#159A1D"
            />
          }
          contentContainerStyle={{ paddingBottom: 32 }}
        >
          {/* Overview Card */}
          <View className="bg-white rounded-2xl p-4 border border-slate-100 mb-4">
            <View className="flex-row items-center justify-between mb-3">
              <View className="flex-1 mr-3">
                <Text className="text-lg font-extrabold text-slate-900">{biller.name}</Text>
                <Text className="text-xs text-slate-500 mt-0.5">
                  {biller.category_name || 'Uncategorized'}
                </Text>
              </View>
              <Text className="text-xl font-black text-slate-900">
                ${Number(biller.amount || 0).toFixed(2)}
              </Text>
            </View>

            <View className="space-y-1.5 border-t border-slate-100 pt-3">
              {biller.account_number && (
                <Text className="text-xs text-slate-600">
                  Account #: <Text className="font-semibold">{biller.account_number}</Text>
                </Text>
              )}
              {biller.phone_number && (
                <Text className="text-xs text-slate-600">
                  Phone: <Text className="font-semibold">{biller.phone_number}</Text>
                </Text>
              )}
              {biller.email && (
                <Text className="text-xs text-slate-600">
                  Email: <Text className="font-semibold">{biller.email}</Text>
                </Text>
              )}
              {biller.due_date && (
                <Text className="text-xs text-slate-600">
                  Due Date:{' '}
                  <Text className="font-semibold">
                    {formatDate(biller.due_date)}
                  </Text>
                </Text>
              )}
            </View>

            <TouchableOpacity
              onPress={() =>
                setPayTarget({
                  type: 'biller',
                  id: biller.id,
                  name: biller.name,
                  amount: Number(biller.amount || 0),
                  categoryName: biller.category_name,
                })
              }
              activeOpacity={0.85}
              className="mt-4 bg-[#159A1D] rounded-xl py-3 items-center justify-center flex-row gap-2"
            >
              <Ionicons name="card-outline" size={18} color="#FFFFFF" />
              <Text className="text-sm font-bold text-white">Pay Biller</Text>
            </TouchableOpacity>
          </View>

          {/* Stats */}
          <View className="flex-row gap-3 mb-5">
            <View className="flex-1 bg-white rounded-2xl p-3.5 border border-slate-100">
              <Text className="text-[11px] font-bold text-slate-400 uppercase">Total Paid</Text>
              <Text className="text-base font-black text-slate-900 mt-1">
                ${Number(stats?.totalPaid || 0).toFixed(2)}
              </Text>
            </View>
            <View className="flex-1 bg-white rounded-2xl p-3.5 border border-slate-100">
              <Text className="text-[11px] font-bold text-slate-400 uppercase">Payments</Text>
              <Text className="text-base font-black text-slate-900 mt-1">
                {stats?.paymentCount ?? 0}
              </Text>
            </View>
            <View className="flex-1 bg-white rounded-2xl p-3.5 border border-slate-100">
              <Text className="text-[11px] font-bold text-slate-400 uppercase">Last Paid</Text>
              <Text className="text-xs font-bold text-slate-700 mt-1.5">
                {stats?.lastPaidDate
                  ? formatDate(stats.lastPaidDate)
                  : 'Never'}
              </Text>
            </View>
          </View>

          {/* Payment History */}
          <Text className="text-sm font-extrabold text-slate-900 mb-2.5">
            Payment History
          </Text>
          {transactions.length === 0 ? (
            <View className="bg-white rounded-2xl p-6 border border-slate-100 items-center">
              <Text className="text-xs text-slate-400">No payments recorded yet.</Text>
            </View>
          ) : (
            <View className="bg-white rounded-2xl border border-slate-100 divide-y divide-slate-100">
              {transactions.map((tx) => (
                <TouchableOpacity
                  key={tx.id}
                  onPress={() => router.push(`/transaction/${tx.id}`)}
                  activeOpacity={0.7}
                  className="p-3.5 flex-row items-center justify-between"
                >
                  <View className="flex-1 mr-3">
                    <View className="flex-row items-center gap-1.5">
                      <Text className="text-sm font-bold text-slate-900" numberOfLines={1}>
                        {tx.title}
                      </Text>
                      {tx.receipt_url && (
                        <Ionicons name="document-attach-outline" size={14} color="#159A1D" />
                      )}
                    </View>
                    <Text className="text-xs text-slate-500 mt-0.5">
                      {formatDate(tx.date)}
                      {tx.description ? ` • ${tx.description}` : ''}
                    </Text>
                  </View>
                  <Text className="text-sm font-black text-rose-600">
                    -${Number(tx.amount || 0).toFixed(2)}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          )}
        </ScrollView>
      )}

      <BillerFormModal
        visible={isEditOpen}
        onClose={() => setIsEditOpen(false)}
        editingBiller={biller || null}
      />
      <PayBillModal target={payTarget} onClose={() => setPayTarget(null)} />
    </View>
  );
}
