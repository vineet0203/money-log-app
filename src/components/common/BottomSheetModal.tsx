import React from 'react';
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  type DimensionValue,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

interface BottomSheetModalProps {
  visible: boolean;
  onClose: () => void;
  title: string;
  searchValue?: string;
  onSearchChange?: (text: string) => void;
  searchPlaceholder?: string;
  minHeight?: DimensionValue;
  maxHeight?: DimensionValue;
  children: React.ReactNode;
}

/**
 * Reusable bottom sheet modal for pickers, filters, and action lists across the app.
 * Enforces a consistent minimum height (65% by default) so sheets never collapse to the bottom.
 */
export default function BottomSheetModal({
  visible,
  onClose,
  title,
  searchValue = '',
  onSearchChange,
  searchPlaceholder = 'Search...',
  minHeight = '65%',
  maxHeight = '85%',
  children,
}: BottomSheetModalProps) {
  const insets = useSafeAreaInsets();

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        className="flex-1 bg-black/40 justify-end"
      >
        <Pressable className="flex-1" onPress={onClose} />
        <View
          className="bg-white rounded-t-3xl"
          style={{
            minHeight,
            maxHeight,
            paddingBottom: Math.max(insets.bottom, 16),
          }}
        >
          {/* Header */}
          <View className="flex-row items-center justify-between px-5 py-4 border-b border-slate-100">
            <Text className="text-base font-extrabold text-slate-900 capitalize">
              {title}
            </Text>
            <TouchableOpacity onPress={onClose} className="p-1">
              <Ionicons name="close" size={22} color="#64748B" />
            </TouchableOpacity>
          </View>

          {/* Optional Search Bar */}
          {onSearchChange && (
            <View className="px-4 pt-3 pb-2">
              <View className="flex-row items-center bg-slate-100 rounded-xl px-3 py-2.5 gap-2">
                <Ionicons name="search" size={16} color="#64748B" />
                <TextInput
                  value={searchValue}
                  onChangeText={onSearchChange}
                  placeholder={searchPlaceholder}
                  className="flex-1 text-sm text-slate-900"
                />
                {searchValue ? (
                  <TouchableOpacity onPress={() => onSearchChange('')}>
                    <Ionicons name="close-circle" size={16} color="#94A3B8" />
                  </TouchableOpacity>
                ) : null}
              </View>
            </View>
          )}

          {children}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
