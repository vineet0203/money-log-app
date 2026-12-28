import React, { useState, useCallback, useMemo } from 'react';
import { View, Text, ScrollView, TouchableOpacity, TextInput, Modal, Alert, ActivityIndicator, RefreshControl } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import Header from '../components/common/Header';
import FloatingActionButton from '../components/common/FloatingActionButton';
import { useCategories, useAddCategory, useUpdateCategory, useDeleteCategory, Category, CategoryType } from '../api/categories';
import { inputBaseStyle } from '../constants/inputStyles';

const AVAILABLE_COLORS = ['#F97316', '#3B82F6', '#A855F7', '#10B981', '#EF4444', '#EAB308', '#06B6D4', '#EC4899'];
const AVAILABLE_ICONS = ['fast-food', 'home', 'car', 'game-controller', 'cart', 'airplane', 'fitness', 'medical', 'book', 'cafe'];

const FILTER_TABS: { id: 'all' | CategoryType; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'expense', label: 'Expense' },
  { id: 'income', label: 'Income' },
];

export default function CategoriesScreen() {
  const { data: categories, isLoading, refetch } = useCategories();
  const addCategoryMutation = useAddCategory();
  const updateCategoryMutation = useUpdateCategory();
  const deleteCategoryMutation = useDeleteCategory();

  const [refreshing, setRefreshing] = useState(false);
  const [typeFilter, setTypeFilter] = useState<'all' | CategoryType>('all');
  const [modalVisible, setModalVisible] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);

  useFocusEffect(
    useCallback(() => {
      refetch();
    }, [refetch])
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await refetch();
    setRefreshing(false);
  }, [refetch]);

  // Form State
  const [formName, setFormName] = useState('');
  const [formType, setFormType] = useState<CategoryType>('expense');
  const [formBudget, setFormBudget] = useState('');
  const [formColor, setFormColor] = useState(AVAILABLE_COLORS[0]);
  const [formIcon, setFormIcon] = useState(AVAILABLE_ICONS[0]);

  const tabCounts = useMemo(() => {
    const all = categories || [];
    return {
      all: all.length,
      expense: all.filter((c) => (c.type || 'expense') === 'expense').length,
      income: all.filter((c) => c.type === 'income').length,
    };
  }, [categories]);

  const filteredCategories = useMemo(() => {
    if (!categories) return [];
    if (typeFilter === 'all') return categories;
    return categories.filter((c) => (c.type || 'expense') === typeFilter);
  }, [categories, typeFilter]);

  const openAddModal = () => {
    setEditingCategory(null);
    setFormName('');
    setFormType(typeFilter === 'income' ? 'income' : 'expense');
    setFormBudget('');
    setFormColor(AVAILABLE_COLORS[0]);
    setFormIcon(AVAILABLE_ICONS[0]);
    setModalVisible(true);
  };

  const openEditModal = (category: Category) => {
    setEditingCategory(category);
    setFormName(category.name);
    setFormType(category.type || 'expense');
    setFormBudget(category.budgetLimit ? category.budgetLimit.toString() : '');
    setFormColor(category.color);
    setFormIcon(category.iconName as any);
    setModalVisible(true);
  };

  const handleSave = () => {
    if (!formName.trim()) {
      Alert.alert('Error', 'Please enter a category name');
      return;
    }

    const parsedBudget = formBudget && formType === 'expense' ? parseFloat(formBudget) : undefined;

    if (editingCategory) {
      updateCategoryMutation.mutate({
        id: editingCategory.id,
        name: formName.trim(),
        type: formType,
        icon_name: formIcon,
        color: formColor,
        budget_limit: parsedBudget
      });
    } else {
      addCategoryMutation.mutate({
        name: formName.trim(),
        type: formType,
        icon_name: formIcon,
        color: formColor,
        budget_limit: parsedBudget
      });
    }
    setModalVisible(false);
  };

  const handleDelete = (id: string) => {
    Alert.alert('Delete Category', 'Are you sure you want to delete this category? Its transactions will be marked as Others.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => {
        deleteCategoryMutation.mutate(id);
      }}
    ]);
  };

  return (
    <View className="flex-1 bg-slate-50">
      <Header title="Categories & Budgets" showBack={true} />

      {/* Expense / Income Filter Tabs */}
      <View className="bg-white px-5 py-2.5 border-b border-slate-100">
        <View className="flex-row bg-slate-100 p-1 rounded-2xl">
          {FILTER_TABS.map((tab) => {
            const isActive = typeFilter === tab.id;
            const count = tabCounts[tab.id];
            return (
              <TouchableOpacity
                key={tab.id}
                onPress={() => setTypeFilter(tab.id)}
                activeOpacity={0.7}
                className={`flex-1 py-2 items-center justify-center rounded-xl flex-row ${
                  isActive ? 'bg-white shadow-xs' : ''
                }`}
              >
                <Text
                  className={`text-xs ${
                    isActive ? 'text-slate-900 font-extrabold' : 'text-slate-500 font-semibold'
                  }`}
                >
                  {tab.label}
                </Text>
                <View
                  className={`ml-1.5 px-1.5 py-0.2 rounded-full ${
                    isActive ? 'bg-slate-100' : 'bg-slate-200/70'
                  }`}
                >
                  <Text
                    className={`text-[10px] ${
                      isActive ? 'text-slate-900 font-bold' : 'text-slate-500 font-medium'
                    }`}
                  >
                    {count}
                  </Text>
                </View>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      <ScrollView 
        contentContainerStyle={{ padding: 20, paddingBottom: 100 }} 
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#6BCB77" />
        }
      >
        {isLoading ? (
          <ActivityIndicator color="#6BCB77" className="mt-10" />
        ) : filteredCategories.length > 0 ? (
          filteredCategories.map(category => {
            const isIncome = category.type === 'income';
            const spent = category.spentThisMonth || 0;
            const budget = !isIncome ? (category.budgetLimit || 0) : 0;
            const progress = budget > 0 ? Math.min((spent / budget) * 100, 100) : 0;
            const isOverBudget = budget > 0 && spent > budget;

            return (
              <View key={category.id} className="bg-white p-4 rounded-3xl mb-4 shadow-sm shadow-slate-100 border border-slate-100">
                <View className="flex-row items-center mb-3">
                  <View className="w-12 h-12 rounded-2xl items-center justify-center mr-4" style={{ backgroundColor: category.color + '20' }}>
                    <Ionicons name={category.iconName as any} size={24} color={category.color} />
                  </View>
                  
                  <View className="flex-1 justify-center">
                    <View className="flex-row items-center flex-wrap gap-1.5">
                      <Text className="text-base font-extrabold text-slate-800">{category.name}</Text>
                      <View
                        className={`px-2 py-0.5 rounded-full border ${
                          isIncome
                            ? 'bg-emerald-50 border-emerald-200'
                            : 'bg-rose-50 border-rose-200'
                        }`}
                      >
                        <Text
                          className={`text-[10px] font-bold ${
                            isIncome ? 'text-[#159A1D]' : 'text-rose-600'
                          }`}
                        >
                          {isIncome ? 'Income' : 'Expense'}
                        </Text>
                      </View>
                    </View>
                    {isIncome ? (
                      <Text className="text-xs font-bold text-[#159A1D] mt-1">
                        Earned ${spent.toFixed(2)} this month
                      </Text>
                    ) : budget > 0 ? (
                      <Text className="text-xs font-bold text-slate-500 mt-1">
                        Spent ${spent.toFixed(2)} of ${budget.toFixed(2)}
                      </Text>
                    ) : (
                      <Text className="text-xs font-medium text-slate-400 mt-1">
                        Spent ${spent.toFixed(2)} (No budget)
                      </Text>
                    )}
                  </View>

                  <TouchableOpacity 
                    className="w-10 h-10 items-center justify-center bg-slate-50 rounded-full mr-2"
                    onPress={() => openEditModal(category)}
                  >
                    <Ionicons name="pencil" size={18} color="#64748B" />
                  </TouchableOpacity>

                  <TouchableOpacity 
                    className="w-10 h-10 items-center justify-center bg-red-50 rounded-full"
                    onPress={() => handleDelete(category.id.toString())}
                  >
                    <Ionicons name="trash" size={18} color="#EF4444" />
                  </TouchableOpacity>
                </View>

                {/* Progress Bar (Only show if budget exists) */}
                {budget > 0 && (
                  <View className="mt-1">
                    <View className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                      <View 
                        className={`h-full rounded-full ${isOverBudget ? 'bg-red-500' : ''}`} 
                        style={{ width: `${progress}%`, backgroundColor: isOverBudget ? '#EF4444' : category.color }} 
                      />
                    </View>
                    {isOverBudget && (
                      <Text className="text-[10px] font-bold text-red-500 mt-1 text-right">
                        Over budget by ${(spent - budget).toFixed(2)}
                      </Text>
                    )}
                  </View>
                )}
              </View>
            );
          })
        ) : (
          <View className="flex-1 items-center justify-center mt-20">
            <Ionicons name="folder-open-outline" size={64} color="#CBD5E1" />
            <Text className="text-slate-400 font-medium mt-4 text-center">
              No categories found. Create one to start tracking your budgets!
            </Text>
          </View>
        )}
      </ScrollView>

      <FloatingActionButton onPress={openAddModal} label="New Category" />

      {/* Add / Edit Modal */}
      <Modal visible={modalVisible} animationType="slide" presentationStyle="formSheet" onRequestClose={() => setModalVisible(false)}>
        <View className="flex-1 bg-white pt-6">
          <View className="flex-row items-center justify-between px-5 pb-4 border-b border-slate-100 mb-6">
            <TouchableOpacity onPress={() => setModalVisible(false)}>
              <Text className="text-slate-500 font-bold text-base">Cancel</Text>
            </TouchableOpacity>
            <Text className="text-lg font-extrabold text-slate-800">
              {editingCategory ? 'Edit Category' : 'New Category'}
            </Text>
            <TouchableOpacity onPress={handleSave}>
              <Text className="text-primary font-bold text-base">Save</Text>
            </TouchableOpacity>
          </View>

          <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40 }}>
            {/* Category Type Selector */}
            <Text className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2 ml-1">Category Type</Text>
            <View className="flex-row bg-slate-100 p-1 rounded-2xl mb-5">
              <TouchableOpacity
                onPress={() => setFormType('expense')}
                activeOpacity={0.7}
                className={`flex-1 py-3 items-center justify-center rounded-xl border ${
                  formType === 'expense'
                    ? 'bg-rose-50 border-rose-200 shadow-xs'
                    : 'border-transparent'
                }`}
              >
                <Text
                  className={`text-sm font-bold ${
                    formType === 'expense' ? 'text-rose-600 font-black' : 'text-slate-500'
                  }`}
                >
                  Expense
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => setFormType('income')}
                activeOpacity={0.7}
                className={`flex-1 py-3 items-center justify-center rounded-xl border ${
                  formType === 'income'
                    ? 'bg-emerald-50 border-emerald-200 shadow-xs'
                    : 'border-transparent'
                }`}
              >
                <Text
                  className={`text-sm font-bold ${
                    formType === 'income' ? 'text-[#159A1D] font-black' : 'text-slate-500'
                  }`}
                >
                  Income
                </Text>
              </TouchableOpacity>
            </View>

            {/* Name Input */}
            <Text className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2 ml-1">Category Name</Text>
            <View className="bg-slate-50 rounded-2xl border border-slate-100 px-4 py-4 mb-5">
              <TextInput 
                value={formName}
                onChangeText={setFormName}
                placeholder={formType === 'income' ? 'e.g. Salary, Freelance' : 'e.g. Groceries'}
                placeholderTextColor="#94A3B8"
                className="text-base font-bold text-slate-800"
                autoFocus={!editingCategory}
                style={inputBaseStyle}
              />
            </View>

            {/* Budget Input (For Expense categories) */}
            {formType === 'expense' && (
              <View className="mb-6">
                <Text className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2 ml-1">Monthly Budget (Optional)</Text>
                <View className="flex-row items-center bg-slate-50 rounded-2xl border border-slate-100 px-4 py-4">
                  <Text className="text-base font-extrabold text-slate-800 mr-1">$</Text>
                  <TextInput 
                    value={formBudget}
                    onChangeText={(val) => {
                      if (val === '' || /^\d{0,8}(\.\d{0,2})?$/.test(val)) {
                        setFormBudget(val);
                      }
                    }}
                    placeholder="0.00 (Min: 0, Max: 99,999,999.99)"
                    placeholderTextColor="#94A3B8"
                    keyboardType="decimal-pad"
                    className="text-base font-bold text-slate-800 flex-1"
                    style={inputBaseStyle}
                  />
                </View>
                <Text className="text-[11px] text-slate-400 mt-1.5 ml-1">
                  Leave blank to skip budget tracking. Max: $99,999,999.99
                </Text>
              </View>
            )}

            {/* Color Picker */}
            <Text className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-3 ml-1">Color Theme</Text>
            <View className="flex-row flex-wrap mb-6">
              {AVAILABLE_COLORS.map(color => (
                <TouchableOpacity 
                  key={color} 
                  onPress={() => setFormColor(color)}
                  className="w-12 h-12 rounded-full items-center justify-center mr-3 mb-3"
                  style={{ backgroundColor: color, borderWidth: formColor === color ? 3 : 0, borderColor: '#1E293B' }}
                >
                  {formColor === color && <Ionicons name="checkmark" size={24} color="#FFF" />}
                </TouchableOpacity>
              ))}
            </View>

            {/* Icon Picker */}
            <Text className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-3 ml-1">Select Icon</Text>
            <View className="flex-row flex-wrap">
              {AVAILABLE_ICONS.map(icon => (
                <TouchableOpacity 
                  key={icon} 
                  onPress={() => setFormIcon(icon)}
                  className={`w-14 h-14 rounded-2xl items-center justify-center mr-3 mb-3 ${formIcon === icon ? 'bg-slate-800' : 'bg-slate-50 border border-slate-100'}`}
                >
                  <Ionicons name={icon as any} size={28} color={formIcon === icon ? '#FFF' : '#64748B'} />
                </TouchableOpacity>
              ))}
            </View>
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}
