import React, { useEffect, useState } from 'react';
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
import * as WebBrowser from 'expo-web-browser';
import type * as ImagePicker from 'expo-image-picker';
import dayjs from 'dayjs';
import Toast from 'react-native-toast-message';
import { useCategories } from '../../api/categories';
import {
  ReceiptItem,
  ScanReceiptResponse,
  useConfirmReceipt,
} from '../../api/receipts';
import { resolveMediaUrl } from '../../utils/media';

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
  if (!asset) return null;
  const mb = typeof asset.fileSize === 'number'
    ? ` (${(asset.fileSize / (1024 * 1024)).toFixed(2)} MB)`
    : '';

  return (
    <Modal visible={Boolean(asset)} transparent animationType="slide" onRequestClose={onCancel}>
      <View className="flex-1 bg-slate-950/75 justify-end">
        <View className="bg-white rounded-t-3xl px-5 pt-5 pb-8 max-h-[90%]">
          <View className="flex-row items-center justify-between mb-3">
            <View className="flex-1 mr-3">
              <Text className="text-base font-extrabold text-slate-900">
                Preview Receipt Before AI Scan
              </Text>
              <Text className="text-xs text-slate-500 mt-0.5" numberOfLines={1}>
                {asset.fileName || 'Selected Receipt'}{mb}
              </Text>
            </View>
            <TouchableOpacity
              onPress={onCancel}
              disabled={isScanning}
              className="p-2 rounded-full bg-slate-100"
            >
              <Ionicons name="close" size={18} color="#475569" />
            </TouchableOpacity>
          </View>

          <View className="h-80 bg-slate-100 rounded-2xl overflow-hidden items-center justify-center mb-4">
            <Image
              source={{ uri: asset.uri }}
              style={{ width: '100%', height: '100%' }}
              resizeMode="contain"
            />
          </View>

          <Text className="text-xs text-slate-500 mb-4">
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
                  <Text className="text-sm font-bold text-white">Confirm & Scan</Text>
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
}

export function ReceiptReviewModal({
  scanResult,
  onClose,
  onNavigateTransaction,
}: ReceiptReviewModalProps) {
  const { data: allCategories = [] } = useCategories();
  const confirmMutation = useConfirmReceipt();

  const [merchantName, setMerchantName] = useState('');
  const [amount, setAmount] = useState('');
  const [receiptDate, setReceiptDate] = useState('');
  const [type, setType] = useState<'expense' | 'income'>('expense');
  const [categoryId, setCategoryId] = useState<number | null>(null);
  const [createSuggestedCat, setCreateSuggestedCat] = useState(false);
  const [suggestedCatName, setSuggestedCatName] = useState('');
  const [suggestedCatColor, setSuggestedCatColor] = useState('#159A1D');
  const [paymentMethod, setPaymentMethod] = useState('');
  const [notes, setNotes] = useState('');
  const [duplicateConfirmed, setDuplicateConfirmed] = useState(false);

  useEffect(() => {
    if (!scanResult) return;
    setMerchantName(scanResult.extracted.merchantName || '');
    setAmount(scanResult.extracted.amount ? String(scanResult.extracted.amount) : '');
    setReceiptDate(scanResult.extracted.receiptDate || dayjs().format('YYYY-MM-DD'));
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
    setPaymentMethod(scanResult.extracted.paymentMethod || '');
    setNotes(scanResult.extracted.notes || '');
    setDuplicateConfirmed(false);
  }, [scanResult]);

  if (!scanResult) return null;

  const filteredCategories = allCategories.filter((c) => (c.type || 'expense') === type);
  const receiptImageUri = resolveMediaUrl(scanResult.receipt.fileUrl);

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
      onClose();
      onNavigateTransaction(res.transactionId);
    } catch (err: any) {
      Toast.show({
        type: 'error',
        text1: err?.response?.data?.error || 'Failed to save transaction',
      });
    }
  };

  return (
    <Modal visible={Boolean(scanResult)} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        className="flex-1 justify-end bg-slate-950/75"
      >
        <View className="bg-white rounded-t-3xl px-5 pt-5 pb-8 max-h-[92%]">
          <View className="flex-row items-center justify-between mb-3">
            <View className="flex-row items-center gap-2 flex-1 mr-3">
              <Ionicons name="sparkles" size={18} color="#159A1D" />
              <Text className="text-base font-extrabold text-slate-900" numberOfLines={1}>
                Review AI Receipt &amp; Confirm
              </Text>
            </View>
            <TouchableOpacity
              onPress={onClose}
              disabled={confirmMutation.isPending}
              className="p-2 rounded-full bg-slate-100"
            >
              <Ionicons name="close" size={18} color="#475569" />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false}>
            {receiptImageUri && !scanResult.receipt.isPdf && (
              <View className="h-44 bg-slate-100 rounded-2xl overflow-hidden mb-3">
                <Image
                  source={{ uri: receiptImageUri }}
                  style={{ width: '100%', height: '100%' }}
                  resizeMode="contain"
                />
              </View>
            )}

            {scanResult.isDuplicate && (
              <View className="bg-amber-50 border border-amber-300 rounded-2xl p-3.5 mb-3">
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

            <View className="mb-3">
              <Text className="text-xs font-bold text-slate-600 mb-1">Merchant / Title</Text>
              <TextInput
                value={merchantName}
                onChangeText={setMerchantName}
                placeholder="Merchant name"
                className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-3 text-sm font-semibold text-slate-900"
              />
            </View>

            <View className="flex-row gap-3 mb-3">
              <View className="flex-1">
                <Text className="text-xs font-bold text-slate-600 mb-1">Amount ($)</Text>
                <TextInput
                  value={amount}
                  onChangeText={setAmount}
                  keyboardType="decimal-pad"
                  placeholder="0.00"
                  className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-3 text-sm font-bold text-slate-900"
                />
              </View>
              <View className="flex-1">
                <Text className="text-xs font-bold text-slate-600 mb-1">Date (YYYY-MM-DD)</Text>
                <TextInput
                  value={receiptDate}
                  onChangeText={setReceiptDate}
                  placeholder="YYYY-MM-DD"
                  className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-3 text-sm text-slate-900"
                />
              </View>
            </View>

            <View className="mb-3">
              <Text className="text-xs font-bold text-slate-600 mb-1.5">Transaction Type</Text>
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
                        : 'bg-white border-slate-200'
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

            {/* Category or Create New Category */}
            <View className="bg-slate-50 border border-slate-200 rounded-2xl p-3 mb-3">
              <View className="flex-row items-center justify-between mb-2">
                <Text className="text-xs font-bold text-slate-700">Category</Text>
                <TouchableOpacity
                  onPress={() => {
                    if (!createSuggestedCat && !suggestedCatName) {
                      setSuggestedCatName(scanResult.extracted.suggestedNewCategory?.name || '');
                    }
                    setCreateSuggestedCat((v) => !v);
                  }}
                >
                  <Text className="text-xs font-bold text-[#159A1D]">
                    {createSuggestedCat ? 'Use Existing' : '+ Create New'}
                  </Text>
                </TouchableOpacity>
              </View>

              {createSuggestedCat ? (
                <View className="bg-white border border-emerald-200 rounded-xl p-2.5">
                  <Text className="text-[11px] font-bold text-[#159A1D] mb-1.5">
                    New {type} category will be created &amp; saved
                  </Text>
                  <TextInput
                    value={suggestedCatName}
                    onChangeText={setSuggestedCatName}
                    placeholder="New category name"
                    className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs font-semibold text-slate-900"
                  />
                </View>
              ) : (
                <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                  <View className="flex-row gap-2">
                    {filteredCategories.map((cat) => {
                      const numericId = Number(cat.id);
                      const selected = categoryId === numericId;
                      return (
                        <TouchableOpacity
                          key={cat.id}
                          onPress={() => setCategoryId(numericId)}
                          className={`px-3 py-2 rounded-xl border ${
                            selected
                              ? 'bg-[#159A1D] border-[#159A1D]'
                              : 'bg-white border-slate-200'
                          }`}
                        >
                          <Text
                            className={`text-xs font-semibold ${
                              selected ? 'text-white' : 'text-slate-700'
                            }`}
                          >
                            {cat.name}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </ScrollView>
              )}
            </View>

            <View className="mb-3">
              <Text className="text-xs font-bold text-slate-600 mb-1">Payment Method</Text>
              <TextInput
                value={paymentMethod}
                onChangeText={setPaymentMethod}
                placeholder="e.g. Visa, Cash, Apple Pay"
                className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-slate-900"
              />
            </View>

            <View className="mb-4">
              <Text className="text-xs font-bold text-slate-600 mb-1">Notes</Text>
              <TextInput
                value={notes}
                onChangeText={setNotes}
                placeholder="Optional notes"
                multiline
                className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs text-slate-900"
              />
            </View>
          </ScrollView>

          <View className="flex-row gap-3 pt-2">
            <TouchableOpacity
              onPress={onClose}
              disabled={confirmMutation.isPending}
              className="py-3.5 px-4 rounded-xl bg-slate-100 items-center justify-center"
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
        </View>
      </KeyboardAvoidingView>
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
  if (!receipt) return null;
  const mediaUri = resolveMediaUrl(receipt.fileUrl);

  return (
    <Modal visible={Boolean(receipt)} transparent animationType="slide" onRequestClose={onClose}>
      <View className="flex-1 bg-slate-950/75 justify-end">
        <View className="bg-white rounded-t-3xl px-5 pt-5 pb-8 max-h-[90%]">
          <View className="flex-row items-center justify-between mb-3">
            <View className="flex-1 mr-3">
              <Text className="text-base font-extrabold text-slate-900" numberOfLines={1}>
                {receipt.merchantName}
              </Text>
              <Text className="text-xs text-slate-500 mt-0.5" numberOfLines={1}>
                {receipt.fileName}
              </Text>
            </View>
            <TouchableOpacity onPress={onClose} className="p-2 rounded-full bg-slate-100">
              <Ionicons name="close" size={18} color="#475569" />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false}>
            {mediaUri ? (
              receipt.isPdf ? (
                <TouchableOpacity
                  onPress={() => WebBrowser.openBrowserAsync(mediaUri)}
                  className="bg-slate-50 border border-slate-200 rounded-2xl p-6 items-center justify-center mb-4"
                >
                  <Ionicons name="document-text-outline" size={40} color="#E11D48" />
                  <Text className="text-sm font-bold text-slate-900 mt-2">PDF Receipt</Text>
                  <Text className="text-xs font-semibold text-[#159A1D] mt-1">
                    Tap to open PDF viewer
                  </Text>
                </TouchableOpacity>
              ) : (
                <View className="h-72 bg-slate-100 rounded-2xl overflow-hidden mb-4">
                  <Image
                    source={{ uri: mediaUri }}
                    style={{ width: '100%', height: '100%' }}
                    resizeMode="contain"
                  />
                </View>
              )
            ) : null}

            <View className="bg-slate-50 rounded-2xl p-3.5 flex-row flex-wrap gap-y-3 mb-4">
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
            </View>

            {receipt.lineItems && receipt.lineItems.length > 0 && (
              <View className="border border-slate-200 rounded-2xl overflow-hidden mb-4">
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
          )}
        </View>
      </View>
    </Modal>
  );
}
