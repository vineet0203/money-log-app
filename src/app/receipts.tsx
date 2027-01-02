import React, { useState, useMemo, useCallback, useEffect } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  Alert,
  Image,
  Platform,
  Modal,
} from 'react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import DateTimePicker from '@react-native-community/datetimepicker';
import dayjs from 'dayjs';
import Toast from 'react-native-toast-message';
import Header from '../components/common/Header';
import SearchBar from '../components/common/SearchBar';
import { validatePickedImageAsset, resolveMediaUrl } from '../utils/media';
import {
  ReceiptFolderSummary,
  ReceiptItem,
  ScanReceiptResponse,
  useDeleteReceipt,
  useDeleteReceiptFolder,
  useFolderReceiptsInfinite,
  useReceiptFoldersInfinite,
  useReceiptsOverview,
  useScanReceipt,
} from '../api/receipts';
import {
  PreUploadPreviewModal,
  ReceiptInspectModal,
  ReceiptReviewModal,
} from '../components/receipts/ReceiptModals';
import { useReceiptDraftStore } from '../store/receiptDraftStore';
import { recordAiReceiptUsageDay } from '../utils/aiFeatureBadge';

export default function ReceiptsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [openFolderDate, setOpenFolderDate] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [datePreset, setDatePreset] = useState<'all' | 'today' | '7d' | '30d' | 'custom'>('all');
  const [customDate, setCustomDate] = useState('');
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [tempPickerDate, setTempPickerDate] = useState<Date>(new Date());

  const {
    pendingAsset,
    setPendingAsset,
    setLocalPreviewUri,
    scanResult,
    setScanResult,
    clearReview,
  } = useReceiptDraftStore();
  const [inspectReceipt, setInspectReceipt] = useState<ReceiptItem | null>(null);
  const [isDuplicatesModalOpen, setIsDuplicatesModalOpen] = useState(false);
  const [duplicateBlockedInfo, setDuplicateBlockedInfo] = useState<{
    message: string;
    transactions: Array<{
      id: number;
      title: string;
      amount: number;
      date: string;
      type: 'expense' | 'income';
    }>;
  } | null>(null);

  // Recover Android camera result if OS recreated the activity while camera was open
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    let active = true;
    ImagePicker.getPendingResultAsync()
      .then((pending) => {
        if (!active || !pending || !('assets' in pending) || pending.canceled) return;
        const asset = pending.assets?.[0];
        if (!asset) return;
        const err = validatePickedImageAsset(asset);
        if (err) {
          Toast.show({ type: 'error', text1: err });
          return;
        }
        setPendingAsset(asset);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [setPendingAsset]);

  const {
    data: overview,
    isLoading: isOverviewLoading,
    refetch: refetchOverview,
  } = useReceiptsOverview();

  const {
    data: foldersData,
    isLoading: isFoldersLoading,
    fetchNextPage: fetchNextFolders,
    hasNextPage: hasMoreFolders,
    isFetchingNextPage: isFetchingMoreFolders,
    refetch: refetchFolders,
    isRefetching: isRefetchingFolders,
  } = useReceiptFoldersInfinite(24, searchQuery, datePreset, customDate);

  const {
    data: folderFilesData,
    isLoading: isFilesLoading,
    fetchNextPage: fetchNextFiles,
    hasNextPage: hasMoreFiles,
    isFetchingNextPage: isFetchingMoreFiles,
    refetch: refetchFiles,
    isRefetching: isRefetchingFiles,
  } = useFolderReceiptsInfinite(openFolderDate, 20, searchQuery);

  const scanMutation = useScanReceipt();
  const deleteReceipt = useDeleteReceipt();
  const deleteFolder = useDeleteReceiptFolder();

  useFocusEffect(
    useCallback(() => {
      recordAiReceiptUsageDay();
      refetchOverview();
      if (openFolderDate) {
        refetchFiles();
      } else {
        refetchFolders();
      }
    }, [openFolderDate, refetchOverview, refetchFolders, refetchFiles])
  );

  const onRefresh = useCallback(() => {
    refetchOverview();
    if (openFolderDate) {
      refetchFiles();
    } else {
      refetchFolders();
    }
  }, [openFolderDate, refetchOverview, refetchFolders, refetchFiles]);

  const folders = useMemo(
    () => foldersData?.pages.flatMap((p) => p.data) ?? [],
    [foldersData]
  );
  const folderFiles = useMemo(
    () => folderFilesData?.pages.flatMap((p) => p.data) ?? [],
    [folderFilesData]
  );

  const handlePickImage = async (fromCamera: boolean) => {
    try {
      if (fromCamera) {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) {
          Toast.show({ type: 'error', text1: 'Camera permission is required' });
          return;
        }
      } else {
        const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!perm.granted) {
          Toast.show({ type: 'error', text1: 'Photo library permission is required' });
          return;
        }
      }

      const res = fromCamera
        ? await ImagePicker.launchCameraAsync({
            mediaTypes: ['images'],
            quality: 0.9,
          })
        : await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ['images'],
            quality: 0.9,
          });

      if (res.canceled || !res.assets?.[0]) return;
      const asset = res.assets[0];
      const err = validatePickedImageAsset(asset);
      if (err) {
        Toast.show({ type: 'error', text1: err });
        return;
      }

      setPendingAsset(asset);
    } catch {
      Toast.show({ type: 'error', text1: 'Unable to pick image' });
    }
  };

  const handleStartScan = async () => {
    if (!pendingAsset) return;
    const pickedUri = pendingAsset.uri;
    try {
      const res = await scanMutation.mutateAsync(pendingAsset);
      setLocalPreviewUri(pickedUri);
      setPendingAsset(null);
      setScanResult(res);
    } catch (err: any) {
      const data = err?.response?.data;
      if (err?.response?.status === 409 && data?.isDuplicate) {
        setPendingAsset(null);
        const txs = Array.isArray(data.matchedTransactions)
          ? data.matchedTransactions
          : data.matchedTransaction
          ? [data.matchedTransaction]
          : [];
        setDuplicateBlockedInfo({
          message: data.error || 'This is a duplicate receipt and is already stored.',
          transactions: txs,
        });
        return;
      }
      if (err?.response?.status === 422 && data?.isInvalidReceipt) {
        setPendingAsset(null);
        Alert.alert(
          'Not a Receipt',
          data.error || 'This file does not appear to be a receipt or payment document.'
        );
        return;
      }
      Toast.show({
        type: 'error',
        text1: data?.error || 'Failed to scan receipt with AI',
      });
    }
  };

  const confirmDeleteFolder = (folderDate: string) => {
    const runDelete = async (deleteTransaction: boolean) => {
      try {
        await deleteFolder.mutateAsync({ date: folderDate, deleteTransaction });
        if (openFolderDate === folderDate) setOpenFolderDate(null);
        Toast.show({
          type: 'success',
          text1: deleteTransaction
            ? 'Folder & associated transactions deleted'
            : 'Receipt folder deleted (transactions kept)',
        });
      } catch (err: any) {
        Toast.show({
          type: 'error',
          text1: err?.response?.data?.error || 'Failed to delete folder',
        });
      }
    };

    Alert.alert(
      'Delete Receipt Folder?',
      `This will permanently delete all receipt images in ${dayjs(folderDate).format(
        'MMM D, YYYY'
      )}.\n\nYour financial transactions will NOT be deleted unless you choose to delete them as well.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete Folder Only',
          onPress: () => runDelete(false),
        },
        {
          text: 'Delete Folder & Transactions',
          style: 'destructive',
          onPress: () => runDelete(true),
        },
      ]
    );
  };

  const confirmDeleteReceipt = (item: ReceiptItem) => {
    const runDelete = async (deleteTransaction: boolean) => {
      try {
        await deleteReceipt.mutateAsync({ id: item.id, deleteTransaction });
        if (inspectReceipt?.id === item.id) setInspectReceipt(null);
        Toast.show({
          type: 'success',
          text1: deleteTransaction
            ? 'Receipt & transaction deleted'
            : 'Receipt deleted (transaction kept)',
        });
      } catch (err: any) {
        Toast.show({
          type: 'error',
          text1: err?.response?.data?.error || 'Failed to delete receipt',
        });
      }
    };

    const buttons: { text: string; style?: 'cancel' | 'destructive' | 'default'; onPress?: () => void }[] = [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete Receipt Only',
        onPress: () => runDelete(false),
      },
    ];
    if (item.transactionId) {
      buttons.push({
        text: 'Delete Receipt & Transaction',
        style: 'destructive',
        onPress: () => runDelete(true),
      });
    }

    Alert.alert(
      'Delete Receipt?',
      item.transactionId
        ? `Remove "${item.fileName}" from your receipt collection?\n\nYour associated transaction will NOT be deleted unless you choose to delete it.`
        : `Remove "${item.fileName}" from your receipt collection?`,
      buttons
    );
  };

  const recent = overview?.recent ?? [];
  const duplicates = overview?.duplicates ?? [];
  const duplicateCount = overview?.stats?.duplicateCount ?? duplicates.length;

  const renderTopSection = () => (
    <View className="px-4 pt-3 pb-2">
      {/* Capture / Upload Hero */}
      <View className="bg-emerald-50/70 border border-emerald-200/80 rounded-2xl p-4 mb-4">
        <View className="flex-row items-center gap-1.5 mb-1">
          <Ionicons name="sparkles" size={14} color="#159A1D" />
          <Text className="text-[11px] font-extrabold text-[#159A1D] uppercase">
            AI Auto-Sort &amp; Duplicate Guard
          </Text>
        </View>
        <Text className="text-base font-extrabold text-slate-900">
          Scan or Upload a Receipt
        </Text>
        <Text className="text-xs text-slate-500 mt-0.5 mb-3">
          Preview first, then AI extracts merchant, amount, category &amp; checks duplicates.
        </Text>

        <View className="flex-row gap-2.5">
          <TouchableOpacity
            onPress={() => handlePickImage(true)}
            activeOpacity={0.85}
            className="flex-1 flex-row items-center justify-center gap-1.5 bg-white border border-slate-200 rounded-xl py-2.5"
          >
            <Ionicons name="camera-outline" size={17} color="#159A1D" />
            <Text className="text-xs font-bold text-slate-800">Take Photo</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => handlePickImage(false)}
            activeOpacity={0.85}
            className="flex-1 flex-row items-center justify-center gap-1.5 bg-[#159A1D] rounded-xl py-2.5"
          >
            <Ionicons name="cloud-upload-outline" size={17} color="#FFFFFF" />
            <Text className="text-xs font-bold text-white">Upload Image</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Summary Stats */}
      <View className="flex-row gap-2.5 mb-4">
        <View className="flex-1 bg-white rounded-2xl p-3 border border-slate-100">
          <Text className="text-[10px] font-bold text-slate-400 uppercase">This Month</Text>
          <Text className="text-base font-black text-slate-900 mt-1">
            ${Number(overview?.stats?.monthlyTotal || 0).toFixed(2)}
          </Text>
        </View>
        <View className="flex-1 bg-white rounded-2xl p-3 border border-slate-100">
          <Text className="text-[10px] font-bold text-slate-400 uppercase">Processed</Text>
          <Text className="text-base font-black text-[#159A1D] mt-1">
            {overview?.stats?.totalCount ?? 0}
          </Text>
        </View>
        <TouchableOpacity
          onPress={() => {
            if (duplicateCount > 0) setIsDuplicatesModalOpen(true);
          }}
          activeOpacity={duplicateCount > 0 ? 0.75 : 1}
          className={`flex-1 rounded-2xl p-3 border ${
            duplicateCount > 0
              ? 'bg-amber-50/70 border-amber-200'
              : 'bg-white border-slate-100'
          }`}
        >
          <Text className="text-[10px] font-bold text-slate-400 uppercase">Duplicates</Text>
          <Text
            className={`text-base font-black mt-1 ${
              duplicateCount > 0 ? 'text-amber-700' : 'text-slate-900'
            }`}
          >
            {duplicateCount}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Latest 5 Processed Receipts (only on root view) */}
      {!openFolderDate && (
        <View className="bg-white rounded-2xl border border-slate-100 p-4 mb-4">
          <View className="flex-row items-center justify-between mb-3">
            <View className="flex-row items-center gap-1.5">
              <Ionicons name="time-outline" size={16} color="#159A1D" />
              <Text className="text-sm font-extrabold text-slate-900">
                Latest 5 Processed Receipts
              </Text>
            </View>
          </View>

          {isOverviewLoading ? (
            <ActivityIndicator color="#159A1D" className="my-4" />
          ) : recent.length === 0 ? (
            <Text className="text-xs text-slate-400 text-center py-4">
              No receipts processed yet.
            </Text>
          ) : (
            <View className="divide-y divide-slate-100">
              {recent.map((item) => {
                const thumb = resolveMediaUrl(item.fileUrl);
                return (
                  <TouchableOpacity
                    key={item.id}
                    onPress={() => setInspectReceipt(item)}
                    activeOpacity={0.75}
                    className="flex-row items-center justify-between py-2.5"
                  >
                    <View className="flex-row items-center flex-1 mr-2">
                      <View className="w-10 h-10 rounded-xl border border-slate-200 bg-slate-50 items-center justify-center overflow-hidden mr-2.5">
                        {thumb && !item.isPdf ? (
                          <Image
                            source={{ uri: thumb }}
                            style={{ width: '100%', height: '100%' }}
                            resizeMode="cover"
                          />
                        ) : (
                          <Ionicons
                            name={item.isPdf ? 'document-text-outline' : 'receipt-outline'}
                            size={18}
                            color={item.isPdf ? '#E11D48' : '#159A1D'}
                          />
                        )}
                      </View>
                      <View className="flex-1">
                        <View className="flex-row items-center gap-1.5">
                          <Text className="text-xs font-bold text-slate-900 flex-shrink" numberOfLines={1}>
                            {item.merchantName}
                          </Text>
                          {item.status === 'duplicate_flagged' && (
                            <View className="bg-amber-100 px-1.5 py-0.5 rounded-md">
                              <Text className="text-[9px] font-extrabold text-amber-800">
                                Duplicate
                              </Text>
                            </View>
                          )}
                        </View>
                        <Text className="text-[11px] text-slate-500" numberOfLines={1}>
                          {item.categoryName} • {dayjs(item.folderDate).format('MMM D, YYYY')}
                        </Text>
                      </View>
                    </View>

                    <View className="items-end">
                      <Text className="text-xs font-black text-slate-900">
                        ${item.amount.toFixed(2)}
                      </Text>
                      {item.transactionId && (
                        <TouchableOpacity
                          onPress={() => router.push(`/transaction/${item.transactionId}`)}
                        >
                          <Text className="text-[10px] font-bold text-[#159A1D] mt-0.5">
                            Transaction →
                          </Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}
        </View>
      )}

      {/* Explorer Header + Search + Date Filters */}
      <View className="bg-white rounded-t-2xl border border-b-0 border-slate-200 px-3.5 pt-3.5 pb-2.5">
        <View className="flex-row items-center justify-between mb-2.5">
          <View className="flex-row items-center gap-2 flex-1">
            {openFolderDate && (
              <TouchableOpacity
                onPress={() => {
                  setOpenFolderDate(null);
                  setSearchQuery('');
                }}
                className="flex-row items-center gap-1 bg-slate-100 px-2.5 py-1.5 rounded-lg"
              >
                <Ionicons name="arrow-back" size={14} color="#334155" />
                <Text className="text-xs font-bold text-slate-700">Back</Text>
              </TouchableOpacity>
            )}
            <View className="flex-row items-center gap-1.5 bg-emerald-50 px-2.5 py-1.5 rounded-lg">
              <Ionicons name="folder-open-outline" size={14} color="#159A1D" />
              <Text className="text-xs font-extrabold text-[#159A1D]">
                {openFolderDate
                  ? dayjs(openFolderDate).format('MMM D, YYYY')
                  : 'Receipt Explorer'}
              </Text>
            </View>
          </View>

          {openFolderDate && (
            <TouchableOpacity
              onPress={() => confirmDeleteFolder(openFolderDate)}
              className="flex-row items-center gap-1 bg-rose-50 border border-rose-200 px-2.5 py-1.5 rounded-lg"
            >
              <Ionicons name="trash-outline" size={13} color="#E11D48" />
              <Text className="text-[11px] font-bold text-rose-600">Delete</Text>
            </TouchableOpacity>
          )}
        </View>

        <View className="mb-2.5">
          <SearchBar
            onSearch={setSearchQuery}
            placeholder="Search merchant or title..."
          />
        </View>

        {!openFolderDate && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <View className="flex-row items-center gap-1.5 pb-1">
              {(
                [
                  { id: 'all', label: 'All Dates' },
                  { id: 'today', label: 'Today' },
                  { id: '7d', label: '7 Days' },
                  { id: '30d', label: '30 Days' },
                ] as const
              ).map((preset) => {
                const active = datePreset === preset.id;
                return (
                  <TouchableOpacity
                    key={preset.id}
                    onPress={() => {
                      setDatePreset(preset.id);
                      setCustomDate('');
                    }}
                    className={`px-3 py-1.5 rounded-lg border ${
                      active
                        ? 'bg-[#159A1D] border-[#159A1D]'
                        : 'bg-white border-slate-200'
                    }`}
                  >
                    <Text
                      className={`text-[11px] font-bold ${
                        active ? 'text-white' : 'text-slate-600'
                      }`}
                    >
                      {preset.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}

              <TouchableOpacity
                onPress={() => {
                  setTempPickerDate(customDate ? new Date(customDate) : new Date());
                  setShowDatePicker(true);
                }}
                className={`flex-row items-center gap-1 px-3 py-1.5 rounded-lg border ${
                  datePreset === 'custom'
                    ? 'bg-[#159A1D] border-[#159A1D]'
                    : 'bg-white border-slate-200'
                }`}
              >
                <Ionicons
                  name="calendar-outline"
                  size={13}
                  color={datePreset === 'custom' ? '#FFFFFF' : '#475569'}
                />
                <Text
                  className={`text-[11px] font-bold ${
                    datePreset === 'custom' ? 'text-white' : 'text-slate-600'
                  }`}
                >
                  {customDate ? dayjs(customDate).format('MMM D') : 'Pick Date'}
                </Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        )}
      </View>
    </View>
  );

  const renderFolderItem = ({ item }: { item: ReceiptFolderSummary }) => (
    <TouchableOpacity
      onPress={() => {
        setOpenFolderDate(item.date);
        setSearchQuery('');
      }}
      activeOpacity={0.75}
      className="mx-4 mb-2 bg-white border border-slate-200/80 rounded-xl px-3.5 py-3 flex-row items-center justify-between"
    >
      <View className="flex-row items-center gap-3 flex-1 mr-2">
        <View className="w-9 h-9 rounded-lg bg-amber-50 border border-amber-200/60 items-center justify-center">
          <Ionicons name="folder" size={18} color="#D97706" />
        </View>
        <View className="flex-1">
          <Text className="text-xs font-extrabold text-slate-900">
            {dayjs(item.date).format('MMM D, YYYY')}
          </Text>
          <Text className="text-[11px] text-slate-500 mt-0.5">
            {item.count} {item.count === 1 ? 'file' : 'files'} • ${item.total.toFixed(2)}
          </Text>
        </View>
      </View>

      <TouchableOpacity
        onPress={() => confirmDeleteFolder(item.date)}
        className="p-1.5 rounded-lg bg-slate-50"
      >
        <Ionicons name="trash-outline" size={15} color="#94A3B8" />
      </TouchableOpacity>
    </TouchableOpacity>
  );

  const renderFileItem = ({ item }: { item: ReceiptItem }) => {
    const thumb = resolveMediaUrl(item.fileUrl);
    return (
      <TouchableOpacity
        onPress={() => setInspectReceipt(item)}
        activeOpacity={0.75}
        className="mx-4 mb-2 bg-white border border-slate-200/80 rounded-xl p-3 flex-row items-center justify-between"
      >
        <View className="flex-row items-center gap-3 flex-1 mr-2">
          <View className="w-11 h-11 rounded-lg border border-slate-200 bg-slate-50 items-center justify-center overflow-hidden">
            {thumb && !item.isPdf ? (
              <Image
                source={{ uri: thumb }}
                style={{ width: '100%', height: '100%' }}
                resizeMode="cover"
              />
            ) : (
              <Ionicons
                name={item.isPdf ? 'document-text-outline' : 'receipt-outline'}
                size={20}
                color={item.isPdf ? '#E11D48' : '#159A1D'}
              />
            )}
          </View>
          <View className="flex-1">
            <Text className="text-xs font-bold text-slate-900" numberOfLines={1}>
              {item.merchantName}
            </Text>
            <Text className="text-[11px] text-slate-400" numberOfLines={1}>
              {item.fileName}
            </Text>
            <Text className="text-[11px] font-bold text-[#159A1D] mt-0.5">
              ${item.amount.toFixed(2)} • {item.categoryName}
            </Text>
          </View>
        </View>

        <View className="flex-row items-center gap-1.5">
          <TouchableOpacity
            onPress={() => setInspectReceipt(item)}
            className="p-1.5 rounded-lg bg-slate-100"
          >
            <Ionicons name="eye-outline" size={15} color="#475569" />
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => confirmDeleteReceipt(item)}
            className="p-1.5 rounded-lg bg-rose-50"
          >
            <Ionicons name="trash-outline" size={15} color="#E11D48" />
          </TouchableOpacity>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <View className="flex-1 bg-slate-50">
      <Header title="AI Receipt Manager" showBack />

      {!openFolderDate ? (
        <FlatList
          data={folders}
          keyExtractor={(item) => item.date}
          renderItem={renderFolderItem}
          ListHeaderComponent={renderTopSection}
          onEndReached={() => {
            if (hasMoreFolders && !isFetchingMoreFolders) fetchNextFolders();
          }}
          onEndReachedThreshold={0.35}
          refreshControl={
            <RefreshControl
              refreshing={isRefetchingFolders}
              onRefresh={onRefresh}
              tintColor="#159A1D"
            />
          }
          ListFooterComponent={
            isFetchingMoreFolders ? (
              <View className="py-4 items-center" style={{ paddingBottom: Math.max(insets.bottom, 16) + 12 }}>
                <ActivityIndicator color="#159A1D" />
              </View>
            ) : (
              <View style={{ height: Math.max(insets.bottom, 16) + 16 }} />
            )
          }
          ListEmptyComponent={
            isFoldersLoading ? (
              <View className="py-12 items-center">
                <ActivityIndicator color="#159A1D" />
              </View>
            ) : (
              <View className="py-10 px-6 items-center">
                <Ionicons name="folder-open-outline" size={38} color="#CBD5E1" />
                <Text className="text-xs font-bold text-slate-600 mt-2">
                  No receipt folders found
                </Text>
              </View>
            )
          }
        />
      ) : (
        <FlatList
          data={folderFiles}
          keyExtractor={(item) => String(item.id)}
          renderItem={renderFileItem}
          ListHeaderComponent={renderTopSection}
          onEndReached={() => {
            if (hasMoreFiles && !isFetchingMoreFiles) fetchNextFiles();
          }}
          onEndReachedThreshold={0.35}
          refreshControl={
            <RefreshControl
              refreshing={isRefetchingFiles}
              onRefresh={onRefresh}
              tintColor="#159A1D"
            />
          }
          ListFooterComponent={
            isFetchingMoreFiles ? (
              <View className="py-4 items-center" style={{ paddingBottom: Math.max(insets.bottom, 16) + 12 }}>
                <ActivityIndicator color="#159A1D" />
              </View>
            ) : (
              <View style={{ height: Math.max(insets.bottom, 16) + 16 }} />
            )
          }
          ListEmptyComponent={
            isFilesLoading ? (
              <View className="py-12 items-center">
                <ActivityIndicator color="#159A1D" />
              </View>
            ) : (
              <View className="py-10 px-6 items-center">
                <Ionicons name="receipt-outline" size={38} color="#CBD5E1" />
                <Text className="text-xs font-bold text-slate-600 mt-2">
                  No receipts in this folder
                </Text>
              </View>
            )
          }
        />
      )}

      {showDatePicker && Platform.OS === 'android' && (
        <DateTimePicker
          value={tempPickerDate}
          mode="date"
          display="default"
          onChange={(event, selectedDate) => {
            setShowDatePicker(false);
            if (event.type === 'set' && selectedDate) {
              setCustomDate(dayjs(selectedDate).format('YYYY-MM-DD'));
              setDatePreset('custom');
            }
          }}
        />
      )}

      {showDatePicker && Platform.OS === 'ios' && (
        <Modal
          visible={showDatePicker}
          transparent
          animationType="slide"
          onRequestClose={() => setShowDatePicker(false)}
        >
          <View className="flex-1 justify-end bg-slate-950/50">
            <View className="bg-white rounded-t-3xl p-4 pb-8">
              <View className="flex-row items-center justify-between pb-2 border-b border-slate-100">
                <TouchableOpacity onPress={() => setShowDatePicker(false)} className="px-2 py-1">
                  <Text className="text-sm font-semibold text-slate-500">Cancel</Text>
                </TouchableOpacity>
                <Text className="text-sm font-bold text-slate-900">Select Date</Text>
                <TouchableOpacity
                  onPress={() => {
                    setCustomDate(dayjs(tempPickerDate).format('YYYY-MM-DD'));
                    setDatePreset('custom');
                    setShowDatePicker(false);
                  }}
                  className="px-2 py-1"
                >
                  <Text className="text-sm font-bold text-[#159A1D]">Done</Text>
                </TouchableOpacity>
              </View>
              <DateTimePicker
                value={tempPickerDate}
                mode="date"
                display="spinner"
                onChange={(_event, selectedDate) => {
                  if (selectedDate) setTempPickerDate(selectedDate);
                }}
              />
            </View>
          </View>
        </Modal>
      )}

      <PreUploadPreviewModal
        asset={pendingAsset}
        isScanning={scanMutation.isPending}
        onCancel={() => {
          if (!scanMutation.isPending) setPendingAsset(null);
        }}
        onConfirmScan={handleStartScan}
      />

      <ReceiptReviewModal
        scanResult={scanResult}
        onClose={clearReview}
        onNavigateTransaction={(txId) => router.push(`/transaction/${txId}`)}
        onSavedNavigate={(savedDate) =>
          router.push(`/(app)/transactions?date=${encodeURIComponent(savedDate)}` as any)
        }
      />

      {/* Duplicate-Flagged Receipts Modal */}
      <Modal
        visible={isDuplicatesModalOpen}
        animationType="slide"
        onRequestClose={() => setIsDuplicatesModalOpen(false)}
      >
        <View className="flex-1 bg-slate-50">
          <View
            className="bg-white border-b border-slate-200 px-4 pb-3 flex-row items-center justify-between"
            style={{ paddingTop: Math.max(insets.top, 12) + 4 }}
          >
            <TouchableOpacity
              onPress={() => setIsDuplicatesModalOpen(false)}
              className="p-2 -ml-1 rounded-full"
            >
              <Ionicons name="arrow-back" size={22} color="#0F172A" />
            </TouchableOpacity>
            <Text className="text-base font-extrabold text-slate-900">
              Duplicate-Flagged Receipts ({duplicates.length})
            </Text>
            <View className="w-8" />
          </View>

          <FlatList
            data={duplicates}
            keyExtractor={(item) => String(item.id)}
            contentContainerStyle={{
              padding: 16,
              paddingBottom: Math.max(insets.bottom, 16) + 16,
            }}
            renderItem={({ item }) => (
              <TouchableOpacity
                onPress={() => {
                  setIsDuplicatesModalOpen(false);
                  setInspectReceipt(item);
                }}
                className="bg-white border border-amber-200 rounded-2xl p-3.5 mb-2.5 flex-row items-center justify-between"
              >
                <View className="flex-1 mr-3">
                  <Text className="text-sm font-bold text-slate-900" numberOfLines={1}>
                    {item.merchantName}
                  </Text>
                  <Text className="text-xs text-slate-500 mt-0.5">
                    {dayjs(item.folderDate).format('MMM D, YYYY')} • {item.categoryName}
                  </Text>
                </View>
                <View className="items-end">
                  <Text className="text-sm font-black text-slate-900">
                    ${item.amount.toFixed(2)}
                  </Text>
                  <TouchableOpacity
                    onPress={() => confirmDeleteReceipt(item)}
                    className="mt-1 px-2 py-0.5 rounded bg-rose-50"
                  >
                    <Text className="text-[10px] font-bold text-rose-600">Delete</Text>
                  </TouchableOpacity>
                </View>
              </TouchableOpacity>
            )}
          />
        </View>
      </Modal>

      <ReceiptInspectModal
        receipt={inspectReceipt}
        onClose={() => setInspectReceipt(null)}
        onNavigateTransaction={(txId) => router.push(`/transaction/${txId}`)}
      />

      {/* Duplicate Upload Blocked Modal with Matching Transaction List */}
      <Modal
        visible={Boolean(duplicateBlockedInfo)}
        animationType="fade"
        transparent
        onRequestClose={() => setDuplicateBlockedInfo(null)}
      >
        <View className="flex-1 bg-black/50 justify-center px-5">
          <View className="bg-white rounded-3xl p-5 max-h-[80%]">
            <View className="flex-row items-start gap-3 mb-3">
              <View className="w-10 h-10 rounded-full bg-amber-100 items-center justify-center">
                <Ionicons name="warning" size={20} color="#B45309" />
              </View>
              <View className="flex-1">
                <Text className="text-base font-extrabold text-slate-900">
                  Duplicate Receipt
                </Text>
                <Text className="text-xs text-slate-600 mt-1">
                  {duplicateBlockedInfo?.message}
                </Text>
              </View>
            </View>

            {duplicateBlockedInfo && duplicateBlockedInfo.transactions.length > 0 ? (
              <ScrollView className="max-h-64 my-2">
                <Text className="text-[11px] font-bold text-slate-400 uppercase mb-2">
                  Matching Transaction(s)
                </Text>
                {duplicateBlockedInfo.transactions.map((tx) => (
                  <TouchableOpacity
                    key={tx.id}
                    onPress={() => {
                      setDuplicateBlockedInfo(null);
                      router.push(`/transaction/${tx.id}` as any);
                    }}
                    className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 mb-2 flex-row items-center justify-between"
                  >
                    <View className="flex-1 mr-3">
                      <Text className="text-sm font-bold text-slate-900" numberOfLines={1}>
                        {tx.title}
                      </Text>
                      <Text className="text-xs text-slate-500 mt-0.5 capitalize">
                        {dayjs(tx.date).format('MMM D, YYYY')} • {tx.type}
                      </Text>
                    </View>
                    <View className="flex-row items-center gap-2">
                      <Text className="text-sm font-black text-slate-900">
                        ${Number(tx.amount || 0).toFixed(2)}
                      </Text>
                      <Ionicons name="chevron-forward" size={16} color="#159A1D" />
                    </View>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            ) : (
              <Text className="text-xs text-slate-500 py-3">
                This receipt is already stored in your Receipt Manager.
              </Text>
            )}

            <TouchableOpacity
              onPress={() => setDuplicateBlockedInfo(null)}
              className="mt-3 bg-slate-900 py-3 rounded-xl items-center"
            >
              <Text className="text-sm font-bold text-white">Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}
