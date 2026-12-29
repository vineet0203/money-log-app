import React, { useState, useMemo, useCallback } from 'react';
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

export default function ReceiptsScreen() {
  const router = useRouter();

  const [openFolderDate, setOpenFolderDate] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [datePreset, setDatePreset] = useState<'all' | 'today' | '7d' | '30d' | 'custom'>('all');
  const [customDate, setCustomDate] = useState('');
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [tempPickerDate, setTempPickerDate] = useState<Date>(new Date());

  const [pendingAsset, setPendingAsset] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [scanResult, setScanResult] = useState<ScanReceiptResponse | null>(null);
  const [inspectReceipt, setInspectReceipt] = useState<ReceiptItem | null>(null);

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
    try {
      const res = await scanMutation.mutateAsync(pendingAsset);
      setPendingAsset(null);
      setScanResult(res);
    } catch (err: any) {
      Toast.show({
        type: 'error',
        text1: err?.response?.data?.error || 'Failed to scan receipt with AI',
      });
    }
  };

  const confirmDeleteFolder = (folderDate: string) => {
    Alert.alert(
      'Delete Receipt Folder?',
      `This will permanently delete all receipt images in ${dayjs(folderDate).format(
        'MMM D, YYYY'
      )}. Your financial transactions will remain intact.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete Folder',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteFolder.mutateAsync(folderDate);
              if (openFolderDate === folderDate) setOpenFolderDate(null);
              Toast.show({ type: 'success', text1: 'Receipt folder deleted' });
            } catch (err: any) {
              Toast.show({
                type: 'error',
                text1: err?.response?.data?.error || 'Failed to delete folder',
              });
            }
          },
        },
      ]
    );
  };

  const confirmDeleteReceipt = (item: ReceiptItem) => {
    Alert.alert(
      'Delete Receipt?',
      `Remove "${item.fileName}" from your receipt collection?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteReceipt.mutateAsync(item.id);
              if (inspectReceipt?.id === item.id) setInspectReceipt(null);
              Toast.show({ type: 'success', text1: 'Receipt deleted' });
            } catch (err: any) {
              Toast.show({
                type: 'error',
                text1: err?.response?.data?.error || 'Failed to delete receipt',
              });
            }
          },
        },
      ]
    );
  };

  const recent = overview?.recent ?? [];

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
        <View className="flex-1 bg-white rounded-2xl p-3 border border-slate-100">
          <Text className="text-[10px] font-bold text-slate-400 uppercase">Folders</Text>
          <Text className="text-base font-black text-slate-900 mt-1">
            {overview?.stats?.folderCount ?? 0}
          </Text>
        </View>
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
                        <Text className="text-xs font-bold text-slate-900" numberOfLines={1}>
                          {item.merchantName}
                        </Text>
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
              <View className="py-4 items-center">
                <ActivityIndicator color="#159A1D" />
              </View>
            ) : (
              <View className="h-8" />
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
              <View className="py-4 items-center">
                <ActivityIndicator color="#159A1D" />
              </View>
            ) : (
              <View className="h-8" />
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
        onClose={() => setScanResult(null)}
        onNavigateTransaction={(txId) => router.push(`/transaction/${txId}`)}
      />

      <ReceiptInspectModal
        receipt={inspectReceipt}
        onClose={() => setInspectReceipt(null)}
        onNavigateTransaction={(txId) => router.push(`/transaction/${txId}`)}
      />
    </View>
  );
}
