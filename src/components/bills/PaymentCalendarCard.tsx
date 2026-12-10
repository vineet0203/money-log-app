import React, { useMemo, useState } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BillCalendarItem, useBillsCalendar } from '../../api/subscriptions';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH_NAMES = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

const STATUS_PRIORITY: Record<BillCalendarItem['status'], number> = {
  Overdue: 4,
  Due: 3,
  Scheduled: 2,
  Paid: 1,
};

const DOT_COLOR: Record<BillCalendarItem['status'], string> = {
  Overdue: '#EF4444',
  Due: '#F59E0B',
  Scheduled: '#0EA5E9',
  Paid: '#159A1D',
};

const BADGE_STYLE: Record<BillCalendarItem['status'], { bg: string; text: string }> = {
  Overdue: { bg: 'bg-rose-50', text: 'text-rose-600' },
  Due: { bg: 'bg-amber-50', text: 'text-amber-700' },
  Scheduled: { bg: 'bg-sky-50', text: 'text-sky-700' },
  Paid: { bg: 'bg-emerald-50', text: 'text-emerald-700' },
};

export function PaymentCalendarCard() {
  const today = new Date();
  const [year, setYear] = useState(today.getFullYear());
  const [month, setMonth] = useState(today.getMonth());
  const [selectedDate, setSelectedDate] = useState({
    year: today.getFullYear(),
    month: today.getMonth(),
    day: today.getDate(),
  });

  const monthParam = `${year}-${String(month + 1).padStart(2, '0')}`;
  const { data: calendarData } = useBillsCalendar(monthParam);

  const billsByDay = useMemo(() => {
    const map = new Map<number, BillCalendarItem[]>();
    for (const item of calendarData?.data || []) {
      const existing = map.get(item.day) || [];
      existing.push(item);
      map.set(item.day, existing);
    }
    return map;
  }, [calendarData]);

  const firstDayOfMonth = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const prevMonth = () => {
    if (month === 0) {
      setMonth(11);
      setYear((y) => y - 1);
    } else {
      setMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (month === 11) {
      setMonth(0);
      setYear((y) => y + 1);
    } else {
      setMonth((m) => m + 1);
    }
  };

  const goToToday = () => {
    const now = new Date();
    setYear(now.getFullYear());
    setMonth(now.getMonth());
    setSelectedDate({
      year: now.getFullYear(),
      month: now.getMonth(),
      day: now.getDate(),
    });
  };

  const getDayPrimaryStatus = (day: number): BillCalendarItem['status'] | undefined => {
    const items = billsByDay.get(day);
    if (!items || items.length === 0) return undefined;
    return [...items].sort((a, b) => STATUS_PRIORITY[b.status] - STATUS_PRIORITY[a.status])[0].status;
  };

  const isSelectedMonth = selectedDate.year === year && selectedDate.month === month;
  const selectedDayBills = isSelectedMonth ? billsByDay.get(selectedDate.day) || [] : [];

  const cells: (number | null)[] = [
    ...Array.from({ length: firstDayOfMonth }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];
  while (cells.length % 7 !== 0) {
    cells.push(null);
  }

  return (
    <View className="bg-white rounded-2xl p-4 border border-slate-100 mb-3">
      <View className="flex-row items-center justify-between mb-3">
        <Text className="text-sm font-extrabold text-slate-900">Payment Calendar</Text>
        <TouchableOpacity
          onPress={goToToday}
          className="px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200"
        >
          <Text className="text-[11px] font-bold text-[#159A1D]">Today</Text>
        </TouchableOpacity>
      </View>

      {/* Month Controls */}
      <View className="flex-row items-center justify-between mb-3">
        <TouchableOpacity onPress={prevMonth} className="p-1.5 rounded-lg bg-slate-50">
          <Ionicons name="chevron-back" size={16} color="#475569" />
        </TouchableOpacity>
        <Text className="text-xs font-bold text-slate-800">
          {MONTH_NAMES[month]} {year}
        </Text>
        <TouchableOpacity onPress={nextMonth} className="p-1.5 rounded-lg bg-slate-50">
          <Ionicons name="chevron-forward" size={16} color="#475569" />
        </TouchableOpacity>
      </View>

      {/* Weekday Header */}
      <View className="flex-row mb-1.5">
        {WEEKDAYS.map((d) => (
          <View key={d} className="flex-1 items-center">
            <Text className="text-[10px] font-bold text-slate-400">{d}</Text>
          </View>
        ))}
      </View>

      {/* Calendar Rows */}
      {Array.from({ length: cells.length / 7 }, (_, rowIdx) => (
        <View key={rowIdx} className="flex-row mb-1">
          {cells.slice(rowIdx * 7, rowIdx * 7 + 7).map((day, colIdx) => {
            if (day === null) {
              return <View key={`empty-${rowIdx}-${colIdx}`} className="flex-1 h-9" />;
            }
            const status = getDayPrimaryStatus(day);
            const isSelected = isSelectedMonth && selectedDate.day === day;
            const isToday =
              year === today.getFullYear() &&
              month === today.getMonth() &&
              day === today.getDate();

            return (
              <TouchableOpacity
                key={`day-${day}`}
                onPress={() => setSelectedDate({ year, month, day })}
                className={`flex-1 h-9 items-center justify-center rounded-xl ${
                  isSelected
                    ? 'bg-[#159A1D]'
                    : isToday
                    ? 'bg-emerald-50 border border-emerald-200'
                    : ''
                }`}
              >
                <Text
                  className={`text-xs font-bold ${
                    isSelected
                      ? 'text-white'
                      : isToday
                      ? 'text-[#159A1D]'
                      : 'text-slate-700'
                  }`}
                >
                  {day}
                </Text>
                {status && (
                  <View
                    style={{
                      width: 5,
                      height: 5,
                      borderRadius: 3,
                      backgroundColor: isSelected ? '#FFFFFF' : DOT_COLOR[status],
                      marginTop: 1,
                    }}
                  />
                )}
              </TouchableOpacity>
            );
          })}
        </View>
      ))}

      {/* Legend */}
      <View className="flex-row flex-wrap items-center justify-between gap-2 pt-2.5 mt-2 border-t border-slate-100">
        {(['Paid', 'Due', 'Overdue', 'Scheduled'] as const).map((status) => (
          <View key={status} className="flex-row items-center gap-1">
            <View
              style={{
                width: 6,
                height: 6,
                borderRadius: 3,
                backgroundColor: DOT_COLOR[status],
              }}
            />
            <Text className="text-[10px] font-semibold text-slate-500">{status}</Text>
          </View>
        ))}
      </View>

      {/* Selected Day Bills */}
      {isSelectedMonth && (
        <View className="mt-3 pt-3 border-t border-slate-100">
          <Text className="text-[11px] font-bold text-slate-500 mb-2">
            {MONTH_NAMES[month]} {selectedDate.day}, {year}
          </Text>
          {selectedDayBills.length === 0 ? (
            <Text className="text-xs text-slate-400">No bills scheduled on this day.</Text>
          ) : (
            <View className="gap-1.5">
              {selectedDayBills.map((item) => {
                const badge = BADGE_STYLE[item.status];
                return (
                  <View
                    key={`${item.id}-${item.name}`}
                    className="flex-row items-center justify-between bg-slate-50 rounded-xl px-3 py-2"
                  >
                    <Text className="text-xs font-semibold text-slate-800 flex-1 mr-2" numberOfLines={1}>
                      {item.name}
                    </Text>
                    <View className="flex-row items-center gap-2">
                      <Text className="text-xs font-bold text-slate-900">
                        ${Number(item.amount || 0).toFixed(2)}
                      </Text>
                      <View className={`px-2 py-0.5 rounded-full ${badge.bg}`}>
                        <Text className={`text-[10px] font-bold ${badge.text}`}>{item.status}</Text>
                      </View>
                    </View>
                  </View>
                );
              })}
            </View>
          )}
        </View>
      )}
    </View>
  );
}
