import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Modal,
  Platform,
} from 'react-native';
import DateTimePicker, {
  type DateTimePickerEvent,
} from '@react-native-community/datetimepicker';
import { Ionicons } from '@expo/vector-icons';
import dayjs from 'dayjs';

interface DateTimeFieldProps {
  label?: string;
  date: string; // YYYY-MM-DD
  time?: string | null; // HH:mm or HH:mm:ss
  onChange: (value: { date: string; time: string }) => void;
  disabled?: boolean;
  compact?: boolean;
}

function buildDateObject(dateStr?: string, timeStr?: string | null): Date {
  const now = new Date();
  let year = now.getFullYear();
  let month = now.getMonth();
  let day = now.getDate();

  if (dateStr && /^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    const [y, m, d] = dateStr.split('-').map(Number);
    year = y;
    month = m - 1;
    day = d;
  }

  let hours = now.getHours();
  let minutes = now.getMinutes();

  if (timeStr && /^\d{1,2}:\d{2}/.test(timeStr.trim())) {
    const [h, m] = timeStr.trim().split(':').map(Number);
    if (h >= 0 && h <= 23 && m >= 0 && m <= 59) {
      hours = h;
      minutes = m;
    }
  }

  return new Date(year, month, day, hours, minutes, 0, 0);
}

export default function DateTimeField({
  label,
  date,
  time,
  onChange,
  disabled = false,
  compact = false,
}: DateTimeFieldProps) {
  const [androidMode, setAndroidMode] = useState<'date' | 'time' | null>(null);
  const [tempDate, setTempDate] = useState<Date>(() => buildDateObject(date, time));
  const [iosOpen, setIosOpen] = useState(false);

  const currentValue = useMemo(() => buildDateObject(date, time), [date, time]);
  const displayText = useMemo(
    () => dayjs(currentValue).format('MMM D, YYYY • h:mm A'),
    [currentValue]
  );

  const emit = (d: Date) => {
    onChange({
      date: dayjs(d).format('YYYY-MM-DD'),
      time: dayjs(d).format('HH:mm:00'),
    });
  };

  const handlePress = () => {
    if (disabled) return;
    const initial = buildDateObject(date, time);
    setTempDate(initial);
    if (Platform.OS === 'ios') {
      setIosOpen(true);
    } else {
      setAndroidMode('date');
    }
  };

  const handleAndroidChange = (event: DateTimePickerEvent, selected?: Date) => {
    if (event.type === 'dismissed' || !selected) {
      setAndroidMode(null);
      return;
    }

    if (androidMode === 'date') {
      const merged = new Date(tempDate);
      merged.setFullYear(selected.getFullYear(), selected.getMonth(), selected.getDate());
      setTempDate(merged);
      setAndroidMode('time');
    } else if (androidMode === 'time') {
      const merged = new Date(tempDate);
      merged.setHours(selected.getHours(), selected.getMinutes(), 0, 0);
      setAndroidMode(null);
      emit(merged);
    }
  };

  return (
    <View>
      {label ? (
        <Text
          className={
            compact
              ? 'text-xs font-bold text-slate-500 uppercase mb-1.5'
              : 'text-xs font-bold text-slate-500 uppercase tracking-wider mb-2 ml-1'
          }
        >
          {label}
        </Text>
      ) : null}

      <TouchableOpacity
        disabled={disabled}
        onPress={handlePress}
        className={`flex-row items-center justify-between border ${
          compact ? 'rounded-xl px-3.5 py-3' : 'rounded-2xl px-4 py-4'
        } ${
          disabled
            ? 'bg-slate-100 border-slate-200'
            : 'bg-slate-50 border-slate-200'
        }`}
      >
        <View className="flex-row items-center flex-1 pr-2">
          <Ionicons
            name="calendar-outline"
            size={compact ? 16 : 18}
            color={disabled ? '#94A3B8' : '#159A1D'}
          />
          <Text
            numberOfLines={1}
            className={`ml-2 font-semibold ${
              compact ? 'text-xs' : 'text-sm'
            } ${disabled ? 'text-slate-500' : 'text-slate-900'}`}
          >
            {displayText}
          </Text>
        </View>
        {!disabled && (
          <Ionicons name="time-outline" size={compact ? 15 : 17} color="#64748B" />
        )}
      </TouchableOpacity>

      {Platform.OS === 'android' && androidMode !== null && (
        <DateTimePicker
          value={tempDate}
          mode={androidMode}
          is24Hour={false}
          display="default"
          onChange={handleAndroidChange}
        />
      )}

      {Platform.OS === 'ios' && (
        <Modal
          visible={iosOpen}
          transparent
          animationType="slide"
          onRequestClose={() => setIosOpen(false)}
        >
          <View className="flex-1 justify-end bg-black/40">
            <View className="bg-white rounded-t-3xl pb-8 pt-3 px-4">
              <View className="flex-row items-center justify-between pb-3 border-b border-slate-100">
                <TouchableOpacity onPress={() => setIosOpen(false)}>
                  <Text className="text-sm font-semibold text-slate-500 px-2 py-1">
                    Cancel
                  </Text>
                </TouchableOpacity>
                <Text className="text-sm font-bold text-slate-900">
                  Select Date & Time
                </Text>
                <TouchableOpacity
                  onPress={() => {
                    emit(tempDate);
                    setIosOpen(false);
                  }}
                >
                  <Text className="text-sm font-bold text-[#159A1D] px-2 py-1">
                    Done
                  </Text>
                </TouchableOpacity>
              </View>
              <DateTimePicker
                value={tempDate}
                mode="datetime"
                display="spinner"
                onChange={(_e, selected) => {
                  if (selected) setTempDate(selected);
                }}
              />
            </View>
          </View>
        </Modal>
      )}
    </View>
  );
}
