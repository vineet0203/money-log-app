import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  Modal,
  TextInput,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Image,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import DateTimePicker, { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import * as ImagePicker from 'expo-image-picker';
import Toast from 'react-native-toast-message';
import { formatDate, formatShortDate, toDateInputString } from '../../utils/date';
import { useCategories } from '../../api/categories';
import { validatePickedImageAsset } from '../../utils/media';
import { BillerData, useCreateBiller, useUpdateBiller, usePayBiller } from '../../api/billers';
import { BillListItem, usePayOccurrence } from '../../api/subscriptions';

interface BillerFormModalProps {
  visible: boolean;
  onClose: () => void;
  editingBiller?: BillerData | null;
}

export function BillerFormModal({ visible, onClose, editingBiller }: BillerFormModalProps) {
  const { data: categories = [] } = useCategories('expense');
  const createBiller = useCreateBiller();
  const updateBiller = useUpdateBiller();

  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [categoryId, setCategoryId] = useState<number | null>(null);
  const [accountNumber, setAccountNumber] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [email, setEmail] = useState('');
  const [dueDate, setDueDate] = useState(toDateInputString());
  const [showDueDatePicker, setShowDueDatePicker] = useState(false);

  useEffect(() => {
    if (!visible) return;
    if (editingBiller) {
      setName(editingBiller.name || '');
      setAmount(editingBiller.amount !== undefined ? String(editingBiller.amount) : '');
      const nextCat = editingBiller.category_id ?? categories[0]?.id;
      setCategoryId(nextCat !== undefined && nextCat !== null ? Number(nextCat) : null);
      setAccountNumber(editingBiller.account_number || '');
      setPhoneNumber(editingBiller.phone_number || '');
      setEmail(editingBiller.email || '');
      setDueDate(editingBiller.due_date ? String(editingBiller.due_date).split('T')[0] : toDateInputString());
    } else {
      setName('');
      setAmount('');
      const defaultCat = categories[0]?.id;
      setCategoryId(defaultCat !== undefined && defaultCat !== null ? Number(defaultCat) : null);
      setAccountNumber('');
      setPhoneNumber('');
      setEmail('');
      setDueDate(toDateInputString());
    }
  }, [visible, editingBiller, categories]);

  const isPending = createBiller.isPending || updateBiller.isPending;

  const handleSave = async () => {
    if (!name.trim()) {
      Toast.show({ type: 'error', text1: 'Biller name is required' });
      return;
    }
    if (!categoryId) {
      Toast.show({ type: 'error', text1: 'Please select an expense category' });
      return;
    }
    const parsedAmount = parseFloat(amount || '0');
    if (isNaN(parsedAmount) || parsedAmount < 0) {
      Toast.show({ type: 'error', text1: 'Enter a valid amount' });
      return;
    }

    const trimmedDueDate = dueDate.trim();
    if (!trimmedDueDate || !/^\d{4}-\d{2}-\d{2}$/.test(trimmedDueDate)) {
      Toast.show({ type: 'error', text1: 'Please select a valid due date' });
      return;
    }

    const payload = {
      name: name.trim(),
      category_id: categoryId,
      amount: parsedAmount,
      account_number: accountNumber.trim() || null,
      phone_number: phoneNumber.trim() || null,
      email: email.trim() || null,
      due_date: trimmedDueDate,
    };

    try {
      if (editingBiller) {
        await updateBiller.mutateAsync({ id: editingBiller.id, ...payload });
        Toast.show({ type: 'success', text1: 'Biller updated' });
      } else {
        await createBiller.mutateAsync(payload);
        Toast.show({ type: 'success', text1: 'Biller added' });
      }
      onClose();
    } catch (err: any) {
      Toast.show({
        type: 'error',
        text1: err?.response?.data?.error || 'Failed to save biller',
      });
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        className="flex-1 justify-end bg-slate-900/45"
      >
        <View className="bg-white rounded-t-3xl px-5 pt-5 pb-8 max-h-[88%]">
          <View className="flex-row items-center justify-between mb-4">
            <Text className="text-lg font-extrabold text-slate-900">
              {editingBiller ? 'Edit Biller / Vendor' : 'Add Biller / Vendor'}
            </Text>
            <TouchableOpacity onPress={onClose} className="p-1.5 rounded-full bg-slate-100">
              <Ionicons name="close" size={20} color="#475569" />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} className="space-y-4">
            <View className="mb-3">
              <Text className="text-xs font-bold text-slate-600 mb-1.5">Biller / Vendor Name *</Text>
              <TextInput
                value={name}
                onChangeText={setName}
                placeholder="e.g. City Electric, Comcast"
                placeholderTextColor="#94A3B8"
                className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-3 text-sm text-slate-900"
              />
            </View>

            <View className="mb-3">
              <Text className="text-xs font-bold text-slate-600 mb-1.5">Category *</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                <View className="flex-row gap-2">
                  {categories.map((cat) => {
                    const catNumericId = Number(cat.id);
                    const selected = categoryId === catNumericId;
                    return (
                      <TouchableOpacity
                        key={cat.id}
                        onPress={() => setCategoryId(catNumericId)}
                        className={`px-3 py-2 rounded-xl border ${
                          selected
                            ? 'bg-[#159A1D] border-[#159A1D]'
                            : 'bg-slate-50 border-slate-200'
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
            </View>

            <View className="mb-3">
              <Text className="text-xs font-bold text-slate-600 mb-1.5">Default Amount ($)</Text>
              <TextInput
                value={amount}
                onChangeText={setAmount}
                keyboardType="decimal-pad"
                placeholder="0.00"
                placeholderTextColor="#94A3B8"
                className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-3 text-sm text-slate-900"
              />
            </View>

            <View className="mb-3">
              <Text className="text-xs font-bold text-slate-600 mb-1.5">Account Number</Text>
              <TextInput
                value={accountNumber}
                onChangeText={setAccountNumber}
                placeholder="Optional account #"
                placeholderTextColor="#94A3B8"
                className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-3 text-sm text-slate-900"
              />
            </View>

            <View className="mb-3">
              <Text className="text-xs font-bold text-slate-600 mb-1.5">Phone Number</Text>
              <TextInput
                value={phoneNumber}
                onChangeText={setPhoneNumber}
                keyboardType="phone-pad"
                placeholder="Optional phone"
                placeholderTextColor="#94A3B8"
                className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-3 text-sm text-slate-900"
              />
            </View>

            <View className="mb-3">
              <Text className="text-xs font-bold text-slate-600 mb-1.5">Email</Text>
              <TextInput
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                placeholder="Optional email"
                placeholderTextColor="#94A3B8"
                className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-3 text-sm text-slate-900"
              />
            </View>

            <View className="mb-4">
              <Text className="text-xs font-bold text-slate-600 mb-1.5">Due Date *</Text>
              <TouchableOpacity
                activeOpacity={0.75}
                onPress={() => setShowDueDatePicker((prev) => !prev)}
                className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-3 flex-row items-center justify-between"
              >
                <Text className="text-sm font-medium text-slate-900">
                  {formatDate(dueDate)}
                </Text>
                <Ionicons name="calendar-outline" size={18} color="#159A1D" />
              </TouchableOpacity>
              {showDueDatePicker && (
                <DateTimePicker
                  value={dueDate ? new Date(`${dueDate}T00:00:00`) : new Date()}
                  mode="date"
                  display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                  onChange={(_event: DateTimePickerEvent, selected?: Date) => {
                    if (Platform.OS !== 'ios') {
                      setShowDueDatePicker(false);
                    }
                    if (selected) {
                      setDueDate(toDateInputString(selected));
                    }
                  }}
                />
              )}
            </View>
          </ScrollView>

          <TouchableOpacity
            onPress={handleSave}
            disabled={isPending}
            activeOpacity={0.85}
            className="mt-2 bg-[#159A1D] rounded-xl py-3.5 items-center justify-center flex-row"
          >
            {isPending ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text className="text-white font-bold text-sm">
                {editingBiller ? 'Save Changes' : 'Add Biller'}
              </Text>
            )}
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export interface PayTarget {
  type: 'occurrence' | 'biller';
  id: number;
  recurringId?: number | null;
  categoryId?: number | null;
  name: string;
  amount: number;
  categoryName?: string | null;
  dueDate?: string | null;
}

export function billItemToPayTarget(item: BillListItem): PayTarget {
  return {
    type: item.item_type === 'biller' ? 'biller' : 'occurrence',
    id: item.id,
    recurringId: item.recurring_id,
    categoryId: item.category_id,
    name: item.name,
    amount: Number(item.amount || 0),
    categoryName: item.category_name,
    dueDate: item.due_date,
  };
}

interface PayBillModalProps {
  target: PayTarget | null;
  onClose: () => void;
}

export function PayBillModal({ target, onClose }: PayBillModalProps) {
  const payOccurrence = usePayOccurrence();
  const payBiller = usePayBiller();

  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(toDateInputString());
  const [notes, setNotes] = useState('');
  const [receiptAsset, setReceiptAsset] = useState<ImagePicker.ImagePickerAsset | null>(null);

  useEffect(() => {
    if (!target) return;
    setAmount(target.amount > 0 ? String(target.amount) : '');
    setDate(toDateInputString());
    setNotes('');
    setReceiptAsset(null);
  }, [target]);

  const isPending = payOccurrence.isPending || payBiller.isPending;

  const pickReceipt = async (fromCamera: boolean) => {
    try {
      if (fromCamera) {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) {
          Alert.alert('Permission needed', 'Please allow camera access to attach a receipt.');
          return;
        }
        const res = await ImagePicker.launchCameraAsync({
          mediaTypes: ['images'],
          quality: 0.8,
        });
        if (!res.canceled && res.assets?.[0]) {
          const validationError = validatePickedImageAsset(res.assets[0]);
          if (validationError) {
            Alert.alert('Invalid Image', validationError);
            return;
          }
          setReceiptAsset(res.assets[0]);
        }
      } else {
        const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!perm.granted) {
          Alert.alert('Permission needed', 'Please allow photo library access to attach a receipt.');
          return;
        }
        const res = await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ['images'],
          quality: 0.8,
        });
        if (!res.canceled && res.assets?.[0]) {
          const validationError = validatePickedImageAsset(res.assets[0]);
          if (validationError) {
            Alert.alert('Invalid Image', validationError);
            return;
          }
          setReceiptAsset(res.assets[0]);
        }
      }
    } catch {
      Toast.show({ type: 'error', text1: 'Could not select receipt image' });
    }
  };

  const handlePay = async () => {
    if (!target) return;
    const parsedAmount = parseFloat(amount || '0');
    if (isNaN(parsedAmount) || parsedAmount <= 0) {
      Toast.show({ type: 'error', text1: 'Enter a valid payment amount' });
      return;
    }

    try {
      if (target.type === 'biller') {
        await payBiller.mutateAsync({
          id: target.id,
          amount: parsedAmount,
          date: date.trim() || toDateInputString(),
          notes: notes.trim() || undefined,
          receipt: receiptAsset,
        });
      } else if (target.recurringId) {
        await payOccurrence.mutateAsync({
          subscriptionId: target.recurringId,
          occurrenceId: target.id,
          amount: parsedAmount,
          date: date.trim() || toDateInputString(),
          category_id: target.categoryId ?? undefined,
          notes: notes.trim() || undefined,
          receipt: receiptAsset,
        });
      }
      Toast.show({ type: 'success', text1: `Paid ${target.name}` });
      onClose();
    } catch (err: any) {
      Toast.show({
        type: 'error',
        text1: err?.response?.data?.error || 'Payment failed',
      });
    }
  };

  return (
    <Modal visible={Boolean(target)} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        className="flex-1 justify-end bg-slate-900/45"
      >
        <View className="bg-white rounded-t-3xl px-5 pt-5 pb-8 max-h-[90%]">
          <View className="flex-row items-center justify-between mb-4">
            <View className="flex-1 mr-3">
              <Text className="text-lg font-extrabold text-slate-900">Record Payment</Text>
              {target && (
                <Text className="text-xs text-slate-500 mt-0.5" numberOfLines={1}>
                  {target.name} {target.categoryName ? `• ${target.categoryName}` : ''}
                </Text>
              )}
            </View>
            <TouchableOpacity onPress={onClose} className="p-1.5 rounded-full bg-slate-100">
              <Ionicons name="close" size={20} color="#475569" />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false}>
            <View className="mb-3">
              <Text className="text-xs font-bold text-slate-600 mb-1.5">Amount ($) *</Text>
              <TextInput
                value={amount}
                onChangeText={setAmount}
                keyboardType="decimal-pad"
                placeholder="0.00"
                placeholderTextColor="#94A3B8"
                className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-3 text-base font-bold text-slate-900"
              />
            </View>

            <View className="mb-3">
              <Text className="text-xs font-bold text-slate-600 mb-1.5">Payment Date (YYYY-MM-DD)</Text>
              <TextInput
                value={date}
                onChangeText={setDate}
                placeholder="YYYY-MM-DD"
                placeholderTextColor="#94A3B8"
                className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-3 text-sm text-slate-900"
              />
            </View>

            <View className="mb-3">
              <Text className="text-xs font-bold text-slate-600 mb-1.5">Notes</Text>
              <TextInput
                value={notes}
                onChangeText={setNotes}
                placeholder="Optional payment note"
                placeholderTextColor="#94A3B8"
                className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-3 text-sm text-slate-900"
              />
            </View>

            {/* Receipt Attachment */}
            <View className="mb-5">
              <Text className="text-xs font-bold text-slate-600 mb-1.5">Receipt (Optional)</Text>
              {receiptAsset ? (
                <View className="flex-row items-center justify-between bg-emerald-50 border border-emerald-200 rounded-xl p-2.5">
                  <View className="flex-row items-center flex-1 mr-2">
                    <Image
                      source={{ uri: receiptAsset.uri }}
                      className="w-10 h-10 rounded-lg mr-2.5 bg-slate-200"
                    />
                    <Text className="text-xs font-semibold text-emerald-900 flex-1" numberOfLines={1}>
                      {receiptAsset.fileName || 'Receipt attached'}
                    </Text>
                  </View>
                  <TouchableOpacity
                    onPress={() => setReceiptAsset(null)}
                    className="p-1.5 rounded-lg bg-white"
                  >
                    <Ionicons name="trash-outline" size={16} color="#E11D48" />
                  </TouchableOpacity>
                </View>
              ) : (
                <View className="flex-row gap-2">
                  <TouchableOpacity
                    onPress={() => pickReceipt(true)}
                    className="flex-1 flex-row items-center justify-center gap-1.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200"
                  >
                    <Ionicons name="camera-outline" size={16} color="#475569" />
                    <Text className="text-xs font-semibold text-slate-700">Camera</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => pickReceipt(false)}
                    className="flex-1 flex-row items-center justify-center gap-1.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200"
                  >
                    <Ionicons name="image-outline" size={16} color="#475569" />
                    <Text className="text-xs font-semibold text-slate-700">Gallery</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>
          </ScrollView>

          <TouchableOpacity
            onPress={handlePay}
            disabled={isPending}
            activeOpacity={0.85}
            className="bg-[#159A1D] rounded-xl py-3.5 items-center justify-center flex-row"
          >
            {isPending ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text className="text-white font-bold text-sm">Confirm Payment</Text>
            )}
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

interface SelectUpcomingBillModalProps {
  visible: boolean;
  onClose: () => void;
  bills: BillListItem[];
  isLoading: boolean;
  mode: 'pay' | 'transaction';
  onSelectBill: (bill: BillListItem) => void;
  onNewTransaction: () => void;
}

export function SelectUpcomingBillModal({
  visible,
  onClose,
  bills,
  isLoading,
  mode,
  onSelectBill,
  onNewTransaction,
}: SelectUpcomingBillModalProps) {
  const [search, setSearch] = useState('');

  useEffect(() => {
    if (visible) setSearch('');
  }, [visible]);

  const filtered = bills.filter((b) => {
    if (b.status === 'Paid') return false;
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      b.name.toLowerCase().includes(q) ||
      (b.category_name || '').toLowerCase().includes(q)
    );
  });

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        className="flex-1 justify-end bg-slate-900/45"
      >
        <View className="bg-white rounded-t-3xl px-5 pt-5 pb-8 max-h-[85%]">
          <View className="flex-row items-center justify-between mb-3">
            <View className="flex-1 mr-3">
              <Text className="text-lg font-extrabold text-slate-900">
                {mode === 'pay' ? 'Pay a Bill' : 'Record Bill Transaction'}
              </Text>
              <Text className="text-xs text-slate-500 mt-0.5">
                Select an unpaid bill or biller to record payment
              </Text>
            </View>
            <TouchableOpacity onPress={onClose} className="p-1.5 rounded-full bg-slate-100">
              <Ionicons name="close" size={20} color="#475569" />
            </TouchableOpacity>
          </View>

          <View className="flex-row items-center bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 mb-3">
            <Ionicons name="search-outline" size={16} color="#94A3B8" />
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder="Search unpaid bills or billers..."
              placeholderTextColor="#94A3B8"
              className="flex-1 ml-2 text-sm text-slate-900 py-0"
            />
          </View>

          <ScrollView showsVerticalScrollIndicator={false} className="max-h-80">
            {isLoading ? (
              <View className="py-10 items-center">
                <ActivityIndicator color="#159A1D" />
              </View>
            ) : filtered.length === 0 ? (
              <View className="py-10 items-center">
                <Text className="text-xs text-slate-400">No unpaid bills found.</Text>
              </View>
            ) : (
              filtered.map((item) => (
                <TouchableOpacity
                  key={`${item.item_type || 'occurrence'}-${item.id}`}
                  onPress={() => {
                    onClose();
                    onSelectBill(item);
                  }}
                  className="flex-row items-center justify-between py-3 px-3 mb-2 rounded-xl bg-slate-50 border border-slate-100"
                >
                  <View className="flex-1 mr-2">
                    <Text className="text-sm font-bold text-slate-900" numberOfLines={1}>
                      {item.name}
                    </Text>
                    <Text className="text-xs text-slate-500 mt-0.5">
                      {item.category_name || 'Bill'} •{' '}
                      {item.item_type === 'biller'
                        ? 'Biller'
                        : `Due ${formatShortDate(item.due_date)}`}
                    </Text>
                  </View>
                  <Text className="text-sm font-black text-[#159A1D]">
                    ${Number(item.amount || 0).toFixed(2)}
                  </Text>
                </TouchableOpacity>
              ))
            )}
          </ScrollView>

          {mode === 'transaction' && (
            <TouchableOpacity
              onPress={() => {
                onClose();
                onNewTransaction();
              }}
              className="mt-3 py-3 rounded-xl border border-slate-200 items-center justify-center"
            >
              <Text className="text-xs font-bold text-slate-700">+ Create New Transaction Instead</Text>
            </TouchableOpacity>
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
