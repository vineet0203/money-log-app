import React, { useState, useCallback } from 'react';
import {
  View,
  FlatList,
  Text,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  Alert,
} from 'react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import Toast from 'react-native-toast-message';
import { formatDate, formatShortDate } from '../utils/date';
import Header from '../components/common/Header';
import SearchBar from '../components/common/SearchBar';
import { useCategories } from '../api/categories';
import { BillerData, useBillersInfinite, useDeleteBiller } from '../api/billers';
import {
  BillerFormModal,
  PayBillModal,
  PayTarget,
} from '../components/bills/BillerModals';

export default function BillersVendorsScreen() {
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('all');
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingBiller, setEditingBiller] = useState<BillerData | null>(null);
  const [payTarget, setPayTarget] = useState<PayTarget | null>(null);

  const { data: categories = [] } = useCategories('expense');
  const {
    data: billersPages,
    isLoading,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    refetch,
    isRefetching,
  } = useBillersInfinite(15, searchQuery, selectedCategoryId);
  const deleteBiller = useDeleteBiller();

  useFocusEffect(
    useCallback(() => {
      refetch();
    }, [refetch])
  );

  const billers = billersPages?.pages.flatMap((page) => page.data) ?? [];

  const handleDelete = (biller: BillerData) => {
    Alert.alert(
      'Delete Biller',
      `Are you sure you want to delete "${biller.name}"?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteBiller.mutateAsync(biller.id);
              Toast.show({ type: 'success', text1: 'Biller deleted' });
            } catch (err: any) {
              Toast.show({
                type: 'error',
                text1: err?.response?.data?.error || 'Failed to delete biller',
              });
            }
          },
        },
      ]
    );
  };

  return (
    <View className="flex-1 bg-slate-50">
      <Header
        title="Billers & Vendors"
        showBack
        rightIcon="add-circle-outline"
        onRightPress={() => {
          setEditingBiller(null);
          setIsFormOpen(true);
        }}
      />

      <FlatList
        data={billers}
        keyExtractor={(item) => String(item.id)}
        refreshControl={
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={refetch}
            tintColor="#159A1D"
          />
        }
        ListHeaderComponent={
          <View className="px-4 pt-3 pb-2">
            <View className="mb-3">
              <SearchBar
                onSearch={setSearchQuery}
                placeholder="Search billers, account, phone..."
              />
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} className="mb-1">
              <View className="flex-row gap-2">
                <TouchableOpacity
                  onPress={() => setSelectedCategoryId('all')}
                  className={`px-3.5 py-1.5 rounded-full border ${
                    selectedCategoryId === 'all'
                      ? 'bg-[#159A1D] border-[#159A1D]'
                      : 'bg-white border-slate-200'
                  }`}
                >
                  <Text
                    className={`text-xs font-bold ${
                      selectedCategoryId === 'all' ? 'text-white' : 'text-slate-600'
                    }`}
                  >
                    All Categories
                  </Text>
                </TouchableOpacity>
                {categories.map((cat) => {
                  const active = selectedCategoryId === String(cat.id);
                  return (
                    <TouchableOpacity
                      key={cat.id}
                      onPress={() => setSelectedCategoryId(String(cat.id))}
                      className={`px-3.5 py-1.5 rounded-full border ${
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
                        {cat.name}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </ScrollView>
          </View>
        }
        renderItem={({ item }) => {
          const color = item.category_color || '#159A1D';
          return (
            <TouchableOpacity
              onPress={() => router.push(`/biller/${item.id}` as any)}
              activeOpacity={0.75}
              className="mx-4 mb-2.5 bg-white rounded-2xl p-4 border border-slate-100"
            >
              <View className="flex-row items-center justify-between">
                <View className="flex-row items-center flex-1 mr-3">
                  <View
                    className="w-10 h-10 rounded-xl items-center justify-center mr-3"
                    style={{ backgroundColor: `${color}18` }}
                  >
                    <Ionicons name="business-outline" size={20} color={color} />
                  </View>
                  <View className="flex-1">
                    <Text className="text-sm font-bold text-slate-900" numberOfLines={1}>
                      {item.name}
                    </Text>
                    <Text className="text-xs text-slate-500 mt-0.5" numberOfLines={1}>
                      {item.category_name || 'Uncategorized'}
                      {item.account_number ? ` • Acct ${item.account_number}` : ''}
                    </Text>
                    {(item.phone_number || item.email) && (
                      <Text className="text-[11px] text-slate-400 mt-0.5" numberOfLines={1}>
                        {[item.phone_number, item.email].filter(Boolean).join(' • ')}
                      </Text>
                    )}
                    {item.due_date && (
                      <Text className="text-[11px] text-emerald-700 font-semibold mt-0.5">
                        Due {formatDate(item.due_date)}
                      </Text>
                    )}
                  </View>
                </View>
                <View className="items-end">
                  <Text className="text-base font-black text-slate-900">
                    ${Number(item.amount || 0).toFixed(2)}
                  </Text>
                  <Text className="text-[10px] text-slate-400 mt-0.5">
                    {item.last_paid_at
                      ? `Paid ${formatShortDate(item.last_paid_at)}`
                      : 'Never paid'}
                  </Text>
                </View>
              </View>

              <View className="flex-row items-center justify-end gap-2 mt-3 pt-2.5 border-t border-slate-100">
                <TouchableOpacity
                  onPress={() => handleDelete(item)}
                  className="p-1.5 rounded-lg bg-rose-50"
                >
                  <Ionicons name="trash-outline" size={16} color="#E11D48" />
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => {
                    setEditingBiller(item);
                    setIsFormOpen(true);
                  }}
                  className="p-1.5 rounded-lg bg-slate-100"
                >
                  <Ionicons name="pencil-outline" size={16} color="#475569" />
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() =>
                    setPayTarget({
                      type: 'biller',
                      id: item.id,
                      name: item.name,
                      amount: Number(item.amount || 0),
                      categoryName: item.category_name,
                    })
                  }
                  className="px-3.5 py-1.5 rounded-lg bg-[#159A1D]"
                >
                  <Text className="text-xs font-bold text-white">Pay</Text>
                </TouchableOpacity>
              </View>
            </TouchableOpacity>
          );
        }}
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
        contentContainerStyle={{ paddingBottom: 28 }}
        ListEmptyComponent={
          isLoading ? (
            <View className="py-16 items-center">
              <ActivityIndicator size="large" color="#159A1D" />
            </View>
          ) : (
            <View className="py-14 px-6 items-center">
              <Ionicons name="business-outline" size={44} color="#CBD5E1" />
              <Text className="text-sm font-bold text-slate-700 mt-3">
                No billers or vendors yet
              </Text>
              <Text className="text-xs text-slate-400 text-center mt-1">
                Tap &ldquo;Add&rdquo; to save utility companies, landlords, or vendors.
              </Text>
            </View>
          )
        }
      />

      <BillerFormModal
        visible={isFormOpen}
        onClose={() => {
          setIsFormOpen(false);
          setEditingBiller(null);
        }}
        editingBiller={editingBiller}
      />
      <PayBillModal target={payTarget} onClose={() => setPayTarget(null)} />
    </View>
  );
}
