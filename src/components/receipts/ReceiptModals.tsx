import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  Image,
  ScrollView,
  TextInput,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as WebBrowser from 'expo-web-browser';
import type * as ImagePicker from 'expo-image-picker';
import dayjs from 'dayjs';
import Toast from 'react-native-toast-message';
import DateTimeField from '../common/DateTimeField';
import { useCategories } from '../../api/categories';
import {
  ReceiptItem,
  ScanReceiptResponse,
  useConfirmReceipt,
  usePaymentMethods,
} from '../../api/receipts';
import { resolveMediaUrl } from '../../utils/media';
import { useReceiptDraftStore } from '../../store/receiptDraftStore';
import BottomSheetModal from '../common/BottomSheetModal';
import FullMediaPreviewModal from '../common/FullMediaPreviewModal';

const FALLBACK_PAID_METHODS = [
  'Credit Card',
  'Debit Card',
  'Cash',
  'Apple Pay',
  'Google Pay',
  'Bank Transfer',
  'Zelle',
  'Interac e-Transfer',
  'Check',
];

const FALLBACK_RECEIVED_METHODS = [
  'Direct Deposit',
  'Bank Transfer',
  'Cash',
  'Check',
  'Zelle',
  'Interac e-Transfer',
];

interface PreUploadPreviewModalProps {
  asset: ImagePicker.ImagePickerAsset | null;
  isScanning: boolean;
  onCancel: () => void;
  onConfirmScan: () => void;
}

export function PreUploadPreviewModal({
  asset,
  isScanning,
  onCancel,
  onConfirmScan,
}: PreUploadPreviewModalProps) {
  const insets = useSafeAreaInsets();
  if (!asset) return null;

  const mb =
    typeof asset.fileSize === 'number'
      ? ` (${(asset.fileSize / (1024 * 1024)).toFixed(2)} MB)`
      : '';

  return (
    <Modal visible={Boolean(asset)} animationType="slide" onRequestClose={onCancel}>
      <View className="flex-1 bg-slate-50">
        {/* Top Full-Screen Header */}
        <View
          className="bg-white border-b border-slate-200 px-4 pb-3 flex-row items-center justify-between"
          style={{ paddingTop: Math.max(insets.top, 12) + 4 }}
        >
          <TouchableOpacity
            onPress={onCancel}
            disabled={isScanning}
            className="p-2 -ml-1 rounded-full"
          >
            <Ionicons name="arrow-back" size={22} color="#0F172A" />
          </TouchableOpacity>
          <View className="flex-1 mx-2">
            <Text className="text-base font-extrabold text-slate-900 text-center">
              Preview Receipt
            </Text>
            <Text className="text-[11px] text-slate-500 text-center" numberOfLines={1}>
              {asset.fileName || 'Selected Receipt'}
              {mb}
            </Text>
          </View>
          <View className="w-8" />
        </View>

        {/* Full Image Preview */}
        <View className="flex-1 p-4 items-center justify-center">
          <View className="w-full h-full bg-white rounded-2xl border border-slate-200 overflow-hidden items-center justify-center p-2">
            <Image
              source={{ uri: asset.uri }}
              style={{ width: '100%', height: '100%' }}
              resizeMode="contain"
            />
          </View>
        </View>

        {/* Bottom Safe-Area Action Bar */}
        <View
          className="bg-white border-t border-slate-200 px-4 pt-3"
          style={{ paddingBottom: Math.max(insets.bottom, 16) + 8 }}
        >
          <Text className="text-xs text-slate-500 text-center mb-3">
            Confirm to upload, optimize losslessly, and extract transaction details with AI.
          </Text>
          <View className="flex-row gap-3">
            <TouchableOpacity
              onPress={onCancel}
              disabled={isScanning}
              className="flex-1 py-3.5 rounded-xl bg-slate-100 items-center justify-center"
            >
              <Text className="text-sm font-bold text-slate-700">Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={onConfirmScan}
              disabled={isScanning}
              className="flex-[1.6] py-3.5 rounded-xl bg-[#159A1D] items-center justify-center flex-row gap-2"
            >
              {isScanning ? (
                <>
                  <ActivityIndicator color="#FFFFFF" size="small" />
                  <Text className="text-sm font-bold text-white">Scanning with AI...</Text>
                </>
              ) : (
                <>
                  <Ionicons name="sparkles" size={16} color="#FFFFFF" />
                  <Text className="text-sm font-bold text-white">Confirm &amp; Scan</Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

interface ReceiptReviewModalProps {
  scanResult: ScanReceiptResponse | null;
  onClose: () => void;
  onNavigateTransaction: (txId: number) => void;
  onSavedNavigate?: (savedDate: string) => void;
}

export function ReceiptReviewModal({
  scanResult,
  onClose,
  onNavigateTransaction,
  onSavedNavigate,
}: ReceiptReviewModalProps) {
  const insets = useSafeAreaInsets();
  const { data: allCategories = [] } = useCategories();
  const { data: apiPaymentMethods = [] } = usePaymentMethods();
  const confirmMutation = useConfirmReceipt();
  const reviewDraft = useReceiptDraftStore((s) => s.reviewDraft);
  const setReviewDraft = useReceiptDraftStore((s) => s.setReviewDraft);
  const localPreviewUri = useReceiptDraftStore((s) => s.localPreviewUri);

  const [merchantName, setMerchantName] = useState('');
  const [amount, setAmount] = useState('');
  const [receiptDate, setReceiptDate] = useState('');
  const [receiptTime, setReceiptTime] = useState('');
  const [type, setType] = useState<'expense' | 'income'>('expense');
  const [categoryId, setCategoryId] = useState<number | null>(null);
  const [createSuggestedCat, setCreateSuggestedCat] = useState(false);
  const [suggestedCatName, setSuggestedCatName] = useState('');
  const [suggestedCatColor, setSuggestedCatColor] = useState('#159A1D');
  const [paymentMethod, setPaymentMethod] = useState('');
  const [isCustomPaymentMethod, setIsCustomPaymentMethod] = useState(false);
  const [notes, setNotes] = useState('');
  const [duplicateConfirmed, setDuplicateConfirmed] = useState(false);
  const [isCategoryPickerOpen, setIsCategoryPickerOpen] = useState(false);
  const [categorySearch, setCategorySearch] = useState('');
  const [isPaymentPickerOpen, setIsPaymentPickerOpen] = useState(false);
  const [paymentSearch, setPaymentSearch] = useState('');
  const [isFullPreviewOpen, setIsFullPreviewOpen] = useState(false);
  const hydratedReceiptIdRef = useRef<number | null>(null);

  const paymentMethodOptions = useMemo(() => {
    const base =
      type === 'income'
        ? FALLBACK_RECEIVED_METHODS
        : apiPaymentMethods.length > 0
        ? apiPaymentMethods
        : FALLBACK_PAID_METHODS;
    const set = new Set<string>(base);
    const extractedPm = scanResult?.extracted?.paymentMethod?.trim();
    if (extractedPm) set.add(extractedPm);
    return Array.from(set);
  }, [type, apiPaymentMethods, scanResult]);

  useEffect(() => {
    if (!scanResult) {
      hydratedReceiptIdRef.current = null;
      return;
    }
    if (reviewDraft && reviewDraft.receiptId === scanResult.receipt.id) {
      setMerchantName(reviewDraft.merchantName);
      setAmount(reviewDraft.amount);
      setReceiptDate(reviewDraft.receiptDate);
      setReceiptTime(reviewDraft.receiptTime || dayjs().format('HH:mm:00'));
      setType(reviewDraft.type);
      setCategoryId(reviewDraft.categoryId);
      setCreateSuggestedCat(reviewDraft.createSuggestedCat);
      setSuggestedCatName(reviewDraft.suggestedCatName);
      setSuggestedCatColor(reviewDraft.suggestedCatColor);
      setPaymentMethod(reviewDraft.paymentMethod);
      setIsCustomPaymentMethod(reviewDraft.isCustomPaymentMethod);
      setNotes(reviewDraft.notes);
      setDuplicateConfirmed(reviewDraft.duplicateConfirmed);
      hydratedReceiptIdRef.current = scanResult.receipt.id;
      return;
    }

    setMerchantName(scanResult.extracted.merchantName || '');
    setAmount(scanResult.extracted.amount ? String(scanResult.extracted.amount) : '');
    setReceiptDate(scanResult.extracted.receiptDate || dayjs().format('YYYY-MM-DD'));
    setReceiptTime(scanResult.extracted.receiptTime || dayjs().format('HH:mm:00'));
    setType(scanResult.extracted.type || 'expense');
    setCategoryId(scanResult.extracted.matchedCategoryId || null);

    if (scanResult.extracted.suggestedNewCategory && !scanResult.extracted.matchedCategoryId) {
      setCreateSuggestedCat(true);
      setSuggestedCatName(scanResult.extracted.suggestedNewCategory.name);
      setSuggestedCatColor(scanResult.extracted.suggestedNewCategory.color || '#159A1D');
    } else {
      setCreateSuggestedCat(false);
      setSuggestedCatName('');
    }

    const extractedPm = scanResult.extracted.paymentMethod?.trim() || '';
    setPaymentMethod(extractedPm);
    setIsCustomPaymentMethod(false);
    setNotes(scanResult.extracted.notes || '');
    setDuplicateConfirmed(false);
    hydratedReceiptIdRef.current = scanResult.receipt.id;
  }, [scanResult?.receipt.id]);

  useEffect(() => {
    if (!scanResult || hydratedReceiptIdRef.current !== scanResult.receipt.id) return;
    setReviewDraft({
      receiptId: scanResult.receipt.id,
      merchantName,
      amount,
      receiptDate,
      receiptTime,
      type,
      categoryId,
      createSuggestedCat,
      suggestedCatName,
      suggestedCatColor,
      paymentMethod,
      isCustomPaymentMethod,
      notes,
      duplicateConfirmed,
    });
  }, [
    scanResult,
    merchantName,
    amount,
    receiptDate,
    receiptTime,
    type,
    categoryId,
    createSuggestedCat,
    suggestedCatName,
    suggestedCatColor,
    paymentMethod,
    isCustomPaymentMethod,
    notes,
    duplicateConfirmed,
    setReviewDraft,
  ]);

  const filteredCategories = useMemo(
    () => allCategories.filter((c) => (c.type || 'expense') === type),
    [allCategories, type]
  );
  const selectedCategory = useMemo(
    () => filteredCategories.find((c) => Number(c.id) === categoryId) || null,
    [filteredCategories, categoryId]
  );
  const searchedCategories = useMemo(() => {
    const q = categorySearch.trim().toLowerCase();
    if (!q) return filteredCategories;
    return filteredCategories.filter((c) => c.name.toLowerCase().includes(q));
  }, [filteredCategories, categorySearch]);
  const searchedPaymentMethods = useMemo(() => {
    const q = paymentSearch.trim().toLowerCase();
    if (!q) return paymentMethodOptions;
    return paymentMethodOptions.filter((pm) => pm.toLowerCase().includes(q));
  }, [paymentMethodOptions, paymentSearch]);

  if (!scanResult) return null;

  const remoteReceiptUri = resolveMediaUrl(scanResult.receipt.fileUrl);
  const receiptImageUri = localPreviewUri || remoteReceiptUri;

  const handleConfirm = async () => {
    const parsedAmount = parseFloat(amount || '0');
    if (isNaN(parsedAmount) || parsedAmount <= 0) {
      Toast.show({ type: 'error', text1: 'Enter a valid amount greater than 0' });
      return;
    }

    if (scanResult.isDuplicate && !duplicateConfirmed) {
      setDuplicateConfirmed(true);
      Toast.show({
        type: 'info',
        text1: 'Duplicate detected',
        text2: 'Tap Confirm again to save anyway.',
      });
      return;
    }

    try {
      const res = await confirmMutation.mutateAsync({
        id: scanResult.receipt.id,
        merchantName: merchantName.trim() || 'Scanned Receipt',
        amount: parsedAmount,
        receiptDate: receiptDate.trim() || dayjs().format('YYYY-MM-DD'),
        receiptTime: receiptTime || dayjs().format('HH:mm:00'),
        type,
        categoryId: !createSuggestedCat ? categoryId : null,
        createCategory: createSuggestedCat && Boolean(suggestedCatName.trim()),
        newCategoryName: createSuggestedCat ? suggestedCatName.trim() : undefined,
        newCategoryColor: createSuggestedCat ? suggestedCatColor : undefined,
        paymentMethod: paymentMethod.trim() || null,
        notes: notes.trim() || null,
      });

      Toast.show({
        type: 'success',
        text1: res.createdCategory
          ? `Created "${res.createdCategory.name}" & saved transaction!`
          : 'Receipt saved and transaction created!',
      });
      const finalDate = receiptDate.trim() || dayjs().format('YYYY-MM-DD');
      onClose();
      if (onSavedNavigate) {
        onSavedNavigate(finalDate);
      } else {
        onNavigateTransaction(res.transactionId);
      }
    } catch (err: any) {
      Toast.show({
        type: 'error',
        text1: err?.response?.data?.error || 'Failed to save transaction',
      });
    }
  };

  return (
    <Modal visible={Boolean(scanResult)} animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        className="flex-1 bg-slate-50"
      >
        {/* Full-Screen Header */}
        <View
          className="bg-white border-b border-slate-200 px-4 pb-3 flex-row items-center justify-between"
          style={{ paddingTop: Math.max(insets.top, 12) + 4 }}
        >
          <TouchableOpacity
            onPress={onClose}
            disabled={confirmMutation.isPending}
            className="p-2 -ml-1 rounded-full"
          >
            <Ionicons name="arrow-back" size={22} color="#0F172A" />
          </TouchableOpacity>
          <View className="flex-row items-center gap-1.5 flex-1 justify-center">
            <Ionicons name="sparkles" size={16} color="#159A1D" />
            <Text className="text-base font-extrabold text-slate-900">
              Review AI Receipt
            </Text>
          </View>
          <View className="w-8" />
        </View>

        <ScrollView
          className="flex-1 px-4 pt-4"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: 24 }}
        >
          {receiptImageUri && !scanResult.receipt.isPdf && (
            <TouchableOpacity
              onPress={() => setIsFullPreviewOpen(true)}
              activeOpacity={0.85}
              className="h-44 bg-white border border-slate-200 rounded-2xl overflow-hidden mb-4 p-1.5 relative"
            >
              <Image
                source={{ uri: receiptImageUri }}
                style={{ width: '100%', height: '100%' }}
                resizeMode="contain"
              />
              <View className="absolute bottom-2.5 right-2.5 bg-slate-900/75 px-2.5 py-1 rounded-full flex-row items-center gap-1">
                <Ionicons name="expand-outline" size={12} color="#FFFFFF" />
                <Text className="text-[10px] font-bold text-white">Full Preview</Text>
              </View>
            </TouchableOpacity>
          )}
          {receiptImageUri && scanResult.receipt.isPdf && (
            <TouchableOpacity
              onPress={() => setIsFullPreviewOpen(true)}
              activeOpacity={0.85}
              className="bg-white border border-slate-200 rounded-2xl p-4 flex-row items-center justify-between mb-4"
            >
              <View className="flex-row items-center gap-3 flex-1">
                <View className="w-11 h-11 rounded-xl bg-rose-50 items-center justify-center">
                  <Ionicons name="document-text-outline" size={24} color="#E11D48" />
                </View>
                <View className="flex-1">
                  <Text className="text-sm font-bold text-slate-900" numberOfLines={1}>
                    {scanResult.receipt.fileName || 'PDF Receipt'}
                  </Text>
                  <Text className="text-xs text-[#159A1D] font-semibold">
                    Tap to preview or download PDF
                  </Text>
                </View>
              </View>
              <Ionicons name="expand-outline" size={18} color="#159A1D" />
            </TouchableOpacity>
          )}

          {scanResult.isDuplicate && (
            <View className="bg-amber-50 border border-amber-300 rounded-2xl p-3.5 mb-4">
              <View className="flex-row items-start gap-2">
                <Ionicons name="warning-outline" size={18} color="#B45309" />
                <View className="flex-1">
                  <Text className="text-xs font-extrabold text-amber-900">
                    Possible Duplicate Detected
                  </Text>
                  <Text className="text-xs text-amber-800 mt-0.5">
                    {scanResult.duplicateReason}
                  </Text>
                </View>
              </View>
              {scanResult.matchedTransaction && (
                <TouchableOpacity
                  onPress={() => {
                    const txId = scanResult.matchedTransaction!.id;
                    onClose();
                    onNavigateTransaction(txId);
                  }}
                  className="mt-2.5 self-start bg-amber-600 px-3 py-1.5 rounded-lg"
                >
                  <Text className="text-xs font-bold text-white">View Existing Transaction</Text>
                </TouchableOpacity>
              )}
            </View>
          )}

          {/* Core Details Card */}
          <View className="bg-white border border-slate-200/80 rounded-2xl p-4 mb-4">
            <Text className="text-xs font-bold text-slate-500 uppercase mb-1.5">
              Merchant / Title
            </Text>
            <TextInput
              value={merchantName}
              onChangeText={setMerchantName}
              placeholder="Merchant name"
              className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-3 text-sm font-semibold text-slate-900 mb-3"
            />

            <View className="mb-3">
              <Text className="text-xs font-bold text-slate-500 uppercase mb-1.5">
                Amount ($)
              </Text>
              <TextInput
                value={amount}
                onChangeText={setAmount}
                keyboardType="decimal-pad"
                placeholder="0.00"
                className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-3 text-sm font-bold text-slate-900"
              />
            </View>

            <View className="mb-3">
              <DateTimeField
                label="Date & Time"
                date={receiptDate || dayjs().format('YYYY-MM-DD')}
                time={receiptTime || dayjs().format('HH:mm:00')}
                compact
                onChange={({ date: nextDate, time: nextTime }) => {
                  setReceiptDate(nextDate);
                  setReceiptTime(nextTime);
                }}
              />
            </View>

            <Text className="text-xs font-bold text-slate-500 uppercase mb-1.5">
              Transaction Type
            </Text>
            <View className="flex-row gap-2">
              {(['expense', 'income'] as const).map((t) => (
                <TouchableOpacity
                  key={t}
                  onPress={() => {
                    setType(t);
                    setCategoryId(null);
                  }}
                  className={`flex-1 py-2.5 rounded-xl border items-center ${
                    type === t
                      ? 'bg-emerald-50 border-[#159A1D]'
                      : 'bg-slate-50 border-slate-200'
                  }`}
                >
                  <Text
                    className={`text-xs font-bold capitalize ${
                      type === t ? 'text-[#159A1D]' : 'text-slate-600'
                    }`}
                  >
                    {t}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          {/* Category Dropdown Select + New Category Input */}
          <View className="bg-white border border-slate-200/80 rounded-2xl p-4 mb-4">
            <View className="flex-row items-center justify-between mb-2">
              <Text className="text-xs font-bold text-slate-500 uppercase">
                Category ({type})
              </Text>
              {createSuggestedCat ? (
                <TouchableOpacity onPress={() => setCreateSuggestedCat(false)}>
                  <Text className="text-xs font-bold text-slate-500">Choose Existing</Text>
                </TouchableOpacity>
              ) : (
                <TouchableOpacity
                  onPress={() => {
                    if (!suggestedCatName) {
                      setSuggestedCatName(scanResult.extracted.suggestedNewCategory?.name || '');
                    }
                    setCreateSuggestedCat(true);
                  }}
                >
                  <Text className="text-xs font-bold text-[#159A1D]">+ New Category</Text>
                </TouchableOpacity>
              )}
            </View>

            {createSuggestedCat ? (
              <View className="bg-emerald-50/60 border border-emerald-200 rounded-xl p-3">
                <Text className="text-xs font-bold text-[#159A1D] mb-1.5">
                  New {type} category will be created &amp; linked
                </Text>
                <TextInput
                  value={suggestedCatName}
                  onChangeText={setSuggestedCatName}
                  placeholder="Enter new category name"
                  className="bg-white border border-emerald-200 rounded-xl px-3.5 py-2.5 text-sm font-semibold text-slate-900"
                />
              </View>
            ) : (
              <TouchableOpacity
                onPress={() => {
                  setCategorySearch('');
                  setIsCategoryPickerOpen(true);
                }}
                activeOpacity={0.75}
                className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-3 flex-row items-center justify-between"
              >
                <View className="flex-row items-center gap-2 flex-1 mr-2">
                  {selectedCategory ? (
                    <>
                      <View
                        className="w-2.5 h-2.5 rounded-full"
                        style={{ backgroundColor: selectedCategory.color || '#159A1D' }}
                      />
                      <Text className="text-sm font-semibold text-slate-900" numberOfLines={1}>
                        {selectedCategory.name}
                      </Text>
                    </>
                  ) : (
                    <Text className="text-sm text-slate-400">
                      {filteredCategories.length === 0
                        ? `No ${type} categories — tap + New Category`
                        : 'Select category...'}
                    </Text>
                  )}
                </View>
                <Ionicons name="chevron-down" size={18} color="#64748B" />
              </TouchableOpacity>
            )}
          </View>

          {/* Payment Method Dropdown Select (with Custom Text) + Notes */}
          <View className="bg-white border border-slate-200/80 rounded-2xl p-4 mb-4">
            <Text className="text-xs font-bold text-slate-500 uppercase mb-2">
              {type === 'income' ? 'How You Received' : 'How You Paid'}
            </Text>

            <TouchableOpacity
              onPress={() => {
                setPaymentSearch('');
                setIsPaymentPickerOpen(true);
              }}
              activeOpacity={0.75}
              className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-3 flex-row items-center justify-between"
            >
              <Text
                className={`text-sm flex-1 mr-2 ${
                  paymentMethod ? 'font-semibold text-slate-900' : 'text-slate-400'
                }`}
                numberOfLines={1}
              >
                {paymentMethod || 'Select or type payment method...'}
              </Text>
              <Ionicons name="chevron-down" size={18} color="#64748B" />
            </TouchableOpacity>

            <Text className="text-xs font-bold text-slate-500 uppercase mt-3 mb-1.5">Notes</Text>
            <TextInput
              value={notes}
              onChangeText={setNotes}
              placeholder="Optional notes"
              multiline
              className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs text-slate-900"
            />
          </View>
        </ScrollView>

        {/* Bottom Safe-Area Action Bar */}
        <View
          className="bg-white border-t border-slate-200 px-4 pt-3 flex-row gap-3"
          style={{ paddingBottom: Math.max(insets.bottom, 16) + 8 }}
        >
          <TouchableOpacity
            onPress={onClose}
            disabled={confirmMutation.isPending}
            className="py-3.5 px-5 rounded-xl bg-slate-100 items-center justify-center"
          >
            <Text className="text-sm font-bold text-slate-700">Discard</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={handleConfirm}
            disabled={confirmMutation.isPending}
            className="flex-1 py-3.5 rounded-xl bg-[#159A1D] items-center justify-center flex-row gap-2"
          >
            {confirmMutation.isPending ? (
              <ActivityIndicator color="#FFFFFF" size="small" />
            ) : (
              <>
                <Ionicons name="checkmark-circle-outline" size={18} color="#FFFFFF" />
                <Text className="text-sm font-bold text-white">
                  {scanResult.isDuplicate && duplicateConfirmed
                    ? 'Save Anyway'
                    : 'Confirm & Save'}
                </Text>
              </>
            )}
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>

      {/* Searchable Category Bottom Sheet */}
      <BottomSheetModal
        visible={isCategoryPickerOpen}
        onClose={() => setIsCategoryPickerOpen(false)}
        title={`Select ${type} Category`}
        searchValue={categorySearch}
        onSearchChange={setCategorySearch}
        searchPlaceholder="Search categories..."
      >
        <ScrollView className="px-4" keyboardShouldPersistTaps="handled">
          <TouchableOpacity
            onPress={() => {
              setIsCategoryPickerOpen(false);
              if (categorySearch.trim()) {
                setSuggestedCatName(categorySearch.trim());
              } else if (!suggestedCatName) {
                setSuggestedCatName(scanResult.extracted.suggestedNewCategory?.name || '');
              }
              setCreateSuggestedCat(true);
            }}
            className="flex-row items-center gap-2.5 py-3 px-3 rounded-xl bg-emerald-50/70 border border-emerald-200 mb-2"
          >
            <Ionicons name="add-circle" size={18} color="#159A1D" />
            <Text className="text-sm font-bold text-[#159A1D]">
              {categorySearch.trim()
                ? `Create "${categorySearch.trim()}"`
                : '+ Create New Category'}
            </Text>
          </TouchableOpacity>

          {searchedCategories.length === 0 ? (
            <Text className="text-xs text-slate-400 text-center py-6">
              No matching categories found.
            </Text>
          ) : (
            searchedCategories.map((cat) => {
              const numericId = Number(cat.id);
              const selected = !createSuggestedCat && categoryId === numericId;
              return (
                <TouchableOpacity
                  key={cat.id}
                  onPress={() => {
                    setCreateSuggestedCat(false);
                    setCategoryId(numericId);
                    setIsCategoryPickerOpen(false);
                  }}
                  className={`flex-row items-center justify-between py-3 px-3 rounded-xl mb-1 ${
                    selected ? 'bg-emerald-50' : ''
                  }`}
                >
                  <View className="flex-row items-center gap-2.5 flex-1">
                    <View
                      className="w-3 h-3 rounded-full"
                      style={{ backgroundColor: cat.color || '#159A1D' }}
                    />
                    <Text
                      className={`text-sm ${
                        selected ? 'font-bold text-[#159A1D]' : 'font-medium text-slate-800'
                      }`}
                    >
                      {cat.name}
                    </Text>
                  </View>
                  {selected && <Ionicons name="checkmark" size={18} color="#159A1D" />}
                </TouchableOpacity>
              );
            })
          )}
        </ScrollView>
      </BottomSheetModal>

      {/* Searchable & Typeable Payment Method Bottom Sheet */}
      <BottomSheetModal
        visible={isPaymentPickerOpen}
        onClose={() => setIsPaymentPickerOpen(false)}
        title={type === 'income' ? 'How You Received' : 'How You Paid'}
        searchValue={paymentSearch}
        onSearchChange={setPaymentSearch}
        searchPlaceholder="Search or type custom method..."
      >
        <ScrollView className="px-4" keyboardShouldPersistTaps="handled">
          {paymentSearch.trim().length > 0 &&
            !paymentMethodOptions.some(
              (pm) => pm.toLowerCase() === paymentSearch.trim().toLowerCase()
            ) && (
              <TouchableOpacity
                onPress={() => {
                  setIsCustomPaymentMethod(true);
                  setPaymentMethod(paymentSearch.trim());
                  setIsPaymentPickerOpen(false);
                }}
                className="flex-row items-center gap-2.5 py-3 px-3 rounded-xl bg-emerald-50/70 border border-emerald-200 mb-2"
              >
                <Ionicons name="add-circle" size={18} color="#159A1D" />
                <Text className="text-sm font-bold text-[#159A1D]">
                  Use &ldquo;{paymentSearch.trim()}&rdquo;
                </Text>
              </TouchableOpacity>
            )}

          {paymentMethod ? (
            <TouchableOpacity
              onPress={() => {
                setIsCustomPaymentMethod(false);
                setPaymentMethod('');
                setIsPaymentPickerOpen(false);
              }}
              className="flex-row items-center justify-between py-2.5 px-3 rounded-xl mb-1"
            >
              <Text className="text-xs font-semibold text-rose-600">
                Clear selection
              </Text>
            </TouchableOpacity>
          ) : null}

          {searchedPaymentMethods.map((pm) => {
            const selected = paymentMethod === pm;
            return (
              <TouchableOpacity
                key={pm}
                onPress={() => {
                  setIsCustomPaymentMethod(false);
                  setPaymentMethod(pm);
                  setIsPaymentPickerOpen(false);
                }}
                className={`flex-row items-center justify-between py-3 px-3 rounded-xl mb-1 ${
                  selected ? 'bg-emerald-50' : ''
                }`}
              >
                <Text
                  className={`text-sm ${
                    selected ? 'font-bold text-[#159A1D]' : 'font-medium text-slate-800'
                  }`}
                >
                  {pm}
                </Text>
                {selected && <Ionicons name="checkmark" size={18} color="#159A1D" />}
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </BottomSheetModal>

      <FullMediaPreviewModal
        visible={isFullPreviewOpen}
        uri={receiptImageUri}
        downloadUri={remoteReceiptUri || receiptImageUri}
        title={merchantName || scanResult.receipt.fileName || 'Receipt'}
        isPdf={scanResult.receipt.isPdf}
        onClose={() => setIsFullPreviewOpen(false)}
      />
    </Modal>
  );
}

interface ReceiptInspectModalProps {
  receipt: ReceiptItem | null;
  onClose: () => void;
  onNavigateTransaction: (txId: number) => void;
}

export function ReceiptInspectModal({
  receipt,
  onClose,
  onNavigateTransaction,
}: ReceiptInspectModalProps) {
  const insets = useSafeAreaInsets();
  const [isFullPreviewOpen, setIsFullPreviewOpen] = useState(false);
  if (!receipt) return null;
  const mediaUri = resolveMediaUrl(receipt.fileUrl);

  return (
    <Modal visible={Boolean(receipt)} animationType="slide" onRequestClose={onClose}>
      <View className="flex-1 bg-slate-50">
        {/* Full-Screen Header */}
        <View
          className="bg-white border-b border-slate-200 px-4 pb-3 flex-row items-center justify-between"
          style={{ paddingTop: Math.max(insets.top, 12) + 4 }}
        >
          <TouchableOpacity onPress={onClose} className="p-2 -ml-1 rounded-full">
            <Ionicons name="arrow-back" size={22} color="#0F172A" />
          </TouchableOpacity>
          <View className="flex-1 mx-2">
            <Text className="text-base font-extrabold text-slate-900 text-center" numberOfLines={1}>
              {receipt.merchantName}
            </Text>
            <Text className="text-[11px] text-slate-500 text-center" numberOfLines={1}>
              {receipt.fileName}
            </Text>
          </View>
          <View className="w-8" />
        </View>

        <ScrollView
          className="flex-1 px-4 pt-4"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: 24 }}
        >
          {mediaUri ? (
            receipt.isPdf ? (
              <TouchableOpacity
                onPress={() => setIsFullPreviewOpen(true)}
                activeOpacity={0.85}
                className="bg-white border border-slate-200 rounded-2xl p-5 flex-row items-center justify-between mb-4"
              >
                <View className="flex-row items-center gap-3 flex-1">
                  <View className="w-12 h-12 rounded-xl bg-rose-50 items-center justify-center">
                    <Ionicons name="document-text-outline" size={26} color="#E11D48" />
                  </View>
                  <View className="flex-1">
                    <Text className="text-sm font-bold text-slate-900" numberOfLines={1}>
                      {receipt.fileName || 'PDF Receipt'}
                    </Text>
                    <Text className="text-xs font-semibold text-[#159A1D] mt-0.5">
                      Tap to preview or download PDF
                    </Text>
                  </View>
                </View>
                <Ionicons name="expand-outline" size={18} color="#159A1D" />
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                onPress={() => setIsFullPreviewOpen(true)}
                activeOpacity={0.85}
                className="h-80 bg-white border border-slate-200 rounded-2xl overflow-hidden mb-4 p-2 relative"
              >
                <Image
                  source={{ uri: mediaUri }}
                  style={{ width: '100%', height: '100%' }}
                  resizeMode="contain"
                />
                <View className="absolute bottom-3 right-3 bg-slate-900/75 px-2.5 py-1 rounded-full flex-row items-center gap-1">
                  <Ionicons name="expand-outline" size={12} color="#FFFFFF" />
                  <Text className="text-[10px] font-bold text-white">Full Preview &amp; Download</Text>
                </View>
              </TouchableOpacity>
            )
          ) : null}

          <View className="bg-white border border-slate-200/80 rounded-2xl p-4 flex-row flex-wrap gap-y-3 mb-4">
            <View className="w-1/2">
              <Text className="text-[11px] text-slate-400 font-bold uppercase">Amount</Text>
              <Text className="text-base font-black text-slate-900 mt-0.5">
                ${receipt.amount.toFixed(2)}
              </Text>
            </View>
            <View className="w-1/2">
              <Text className="text-[11px] text-slate-400 font-bold uppercase">Date</Text>
              <Text className="text-sm font-bold text-slate-800 mt-0.5">
                {dayjs(receipt.folderDate).format('MMM D, YYYY')}
              </Text>
            </View>
            <View className="w-1/2">
              <Text className="text-[11px] text-slate-400 font-bold uppercase">Category</Text>
              <Text className="text-sm font-bold text-slate-800 mt-0.5">
                {receipt.categoryName}
              </Text>
            </View>
            <View className="w-1/2">
              <Text className="text-[11px] text-slate-400 font-bold uppercase">Type</Text>
              <Text className="text-sm font-bold capitalize text-slate-800 mt-0.5">
                {receipt.type}
              </Text>
            </View>
            {receipt.paymentMethod && (
              <View className="w-full pt-2 border-t border-slate-100">
                <Text className="text-[11px] text-slate-400 font-bold uppercase">
                  Payment Method
                </Text>
                <Text className="text-sm font-bold text-slate-800 mt-0.5">
                  {receipt.paymentMethod}
                </Text>
              </View>
            )}
          </View>

          {receipt.lineItems && receipt.lineItems.length > 0 && (
            <View className="bg-white border border-slate-200 rounded-2xl overflow-hidden mb-4">
              <View className="bg-slate-50 px-3.5 py-2 border-b border-slate-200">
                <Text className="text-xs font-extrabold text-slate-600 uppercase">
                  Line Items
                </Text>
              </View>
              {receipt.lineItems.map((li, idx) => (
                <View
                  key={idx}
                  className="flex-row items-center justify-between px-3.5 py-2.5 border-b border-slate-100"
                >
                  <Text className="text-xs text-slate-700 font-medium flex-1 mr-2">
                    {li.qty}× {li.name}
                  </Text>
                  <Text className="text-xs font-bold text-slate-900">
                    ${li.price.toFixed(2)}
                  </Text>
                </View>
              ))}
              {receipt.taxAmount !== null && receipt.taxAmount > 0 && (
                <View className="flex-row items-center justify-between px-3.5 py-2.5 bg-slate-50">
                  <Text className="text-xs text-slate-500">Tax</Text>
                  <Text className="text-xs font-bold text-slate-700">
                    ${receipt.taxAmount.toFixed(2)}
                  </Text>
                </View>
              )}
            </View>
          )}
        </ScrollView>

        {receipt.transactionId && (
          <View
            className="bg-white border-t border-slate-200 px-4 pt-3"
            style={{ paddingBottom: Math.max(insets.bottom, 16) + 8 }}
          >
            <TouchableOpacity
              onPress={() => {
                const txId = receipt.transactionId!;
                onClose();
                onNavigateTransaction(txId);
              }}
              className="py-3.5 rounded-xl bg-[#159A1D] items-center justify-center flex-row gap-2"
            >
              <Text className="text-sm font-bold text-white">Go to Transaction</Text>
              <Ionicons name="arrow-forward" size={16} color="#FFFFFF" />
            </TouchableOpacity>
          </View>
        )}
      </View>

      <FullMediaPreviewModal
        visible={isFullPreviewOpen}
        uri={mediaUri}
        title={receipt.merchantName || receipt.fileName || 'Receipt'}
        isPdf={receipt.isPdf}
        onClose={() => setIsFullPreviewOpen(false)}
      />
    </Modal>
  );
}
