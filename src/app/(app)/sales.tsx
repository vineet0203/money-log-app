import React, { memo, useCallback, useMemo, useState } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  Modal,
  TextInput,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import Toast from 'react-native-toast-message';
import SearchBar from '../../components/common/SearchBar';
import PosReceipt, { PosReceiptData } from '../../components/pos/PosReceipt';
import { useUser } from '../../api/users';
import { openWhatsAppWithMessage } from '../../utils/whatsapp';
import { buildReceiptShareMessage } from '../../utils/receiptShareText';
import {
  fetchOrderReceiptHtml,
  createReceiptShareLink,
  PosOrder,
  PosProduct,
  PosProductVariant,
  useCreatePosOrder,
  useMarkPosOrderPaid,
  usePosCategories,
  usePosProductsInfinite,
  usePosSettings,
} from '../../api/pos';

interface CartItem {
  productId: number;
  variantId: number;
  productName: string;
  variantTitle: string;
  sku: string;
  barcode?: string | null;
  unitPrice: number;
  unitCost: number;
  qty: number;
  maxStock: number;
}

interface PosProductCardProps {
  product: PosProduct;
  currencySymbol: string;
  cartQtyMap: Record<number, number>;
  onAdd: (product: PosProduct, variant: PosProductVariant) => void;
  onUpdateQty: (variantId: number, delta: number) => void;
}

const PosProductCard = memo(function PosProductCard({
  product,
  currencySymbol,
  cartQtyMap,
  onAdd,
  onUpdateQty,
}: PosProductCardProps) {
  const variants = product.variants || [];
  return (
    <View className="bg-white rounded-2xl border border-slate-100 mb-3 overflow-hidden shadow-sm shadow-slate-100">
      <View className="px-4 py-3 bg-slate-50/70 border-b border-slate-100 flex-row items-center justify-between">
        <View className="flex-1 mr-2">
          <Text className="text-sm font-extrabold text-slate-900" numberOfLines={1}>
            {product.name}
          </Text>
          <Text className="text-[11px] text-slate-500 mt-0.5" numberOfLines={1}>
            {[product.category_name, product.brand_name].filter(Boolean).join(' • ') ||
              'POS Product'}
          </Text>
        </View>
        <Text className="text-[11px] font-bold text-slate-400">
          {variants.length} {variants.length === 1 ? 'variant' : 'variants'}
        </Text>
      </View>

      <View className="divide-y divide-slate-100">
        {variants.map((variant) => {
          const qtyInCart = cartQtyMap[variant.id] || 0;
          const stock = Number(variant.stock_quantity || 0);
          const isOutOfStock = stock <= 0;

          return (
            <View
              key={variant.id}
              className={`px-4 py-3 flex-row items-center justify-between ${
                isOutOfStock ? 'opacity-55 bg-slate-50/40' : ''
              }`}
            >
              <View className="flex-1 mr-3">
                <Text className="text-xs font-bold text-slate-800" numberOfLines={1}>
                  {variant.title || 'Standard'}
                </Text>
                <View className="flex-row flex-wrap items-center gap-2 mt-1">
                  {variant.sku ? (
                    <Text className="text-[10px] font-mono text-slate-500">
                      {variant.sku}
                    </Text>
                  ) : null}
                  <View
                    className={`px-1.5 py-0.5 rounded ${
                      isOutOfStock
                        ? 'bg-rose-50'
                        : stock <= 5
                        ? 'bg-amber-50'
                        : 'bg-emerald-50'
                    }`}
                  >
                    <Text
                      className={`text-[10px] font-bold ${
                        isOutOfStock
                          ? 'text-rose-600'
                          : stock <= 5
                          ? 'text-amber-700'
                          : 'text-[#159A1D]'
                      }`}
                    >
                      {isOutOfStock ? 'Out of stock' : `${stock} in stock`}
                    </Text>
                  </View>
                </View>
              </View>

              <View className="flex-row items-center gap-3">
                <Text className="text-sm font-black text-slate-900">
                  {currencySymbol}
                  {Number(variant.selling_price || 0).toFixed(2)}
                </Text>

                {qtyInCart > 0 ? (
                  <View className="flex-row items-center bg-[#159A1D] rounded-xl overflow-hidden">
                    <TouchableOpacity
                      onPress={() => onUpdateQty(variant.id, -1)}
                      activeOpacity={0.75}
                      className="px-2.5 py-1.5"
                    >
                      <Ionicons name="remove" size={16} color="#FFFFFF" />
                    </TouchableOpacity>
                    <Text className="text-xs font-extrabold text-white px-1.5 min-w-[20px] text-center">
                      {qtyInCart}
                    </Text>
                    <TouchableOpacity
                      disabled={isOutOfStock}
                      onPress={() => onAdd(product, variant)}
                      activeOpacity={0.75}
                      className="px-2.5 py-1.5"
                    >
                      <Ionicons name="add" size={16} color="#FFFFFF" />
                    </TouchableOpacity>
                  </View>
                ) : (
                  <TouchableOpacity
                    disabled={isOutOfStock}
                    onPress={() => onAdd(product, variant)}
                    activeOpacity={0.8}
                    className={`px-3 py-1.5 rounded-xl flex-row items-center gap-1 ${
                      isOutOfStock ? 'bg-slate-200' : 'bg-[#159A1D]'
                    }`}
                  >
                    <Ionicons
                      name="add"
                      size={15}
                      color={isOutOfStock ? '#94A3B8' : '#FFFFFF'}
                    />
                    <Text
                      className={`text-xs font-bold ${
                        isOutOfStock ? 'text-slate-500' : 'text-white'
                      }`}
                    >
                      Add
                    </Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
});

const TENDERS: Array<{
  mode: 'Cash' | 'Card' | 'UPI';
  icon: keyof typeof Ionicons.glyphMap;
}> = [
  { mode: 'Cash', icon: 'cash-outline' },
  { mode: 'Card', icon: 'card-outline' },
  { mode: 'UPI', icon: 'qr-code-outline' },
];

export default function SalesScreen() {
  const insets = useSafeAreaInsets();
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | number>('all');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [isTicketOpen, setIsTicketOpen] = useState(false);
  const [isCustomerModalOpen, setIsCustomerModalOpen] = useState(false);

  // Customer & payment state
  const [customerName, setCustomerName] = useState('Walk-in Customer');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [selectedTender, setSelectedTender] =
    useState<'Cash' | 'Card' | 'UPI'>('Cash');
  const [pendingOrder, setPendingOrder] = useState<PosOrder | null>(null);

  const { data: user } = useUser();
  const { data: categories = [] } = usePosCategories();
  const { data: posSettings } = usePosSettings();
  const createOrder = useCreatePosOrder();
  const markOrderPaid = useMarkPosOrderPaid();

  const effectiveCashier = useMemo(
    () =>
      posSettings?.cashierName?.trim() ||
      user?.name?.trim() ||
      user?.email ||
      'Store Staff',
    [posSettings?.cashierName, user?.name, user?.email]
  );

  const {
    data: productsPages,
    isLoading,
    isRefetching,
    refetch,
    hasNextPage,
    fetchNextPage,
    isFetchingNextPage,
  } = usePosProductsInfinite({
    search: debouncedSearch || undefined,
    category_id: selectedCategoryId,
    limit: 15,
  });

  const products = useMemo(() => {
    const pages = productsPages?.pages || [];
    const merged = pages.flatMap((p) => p.data || []);
    const seen = new Set<number>();
    return merged.filter((p) => {
      if (seen.has(p.id)) return false;
      seen.add(p.id);
      return true;
    });
  }, [productsPages]);

  const currencySymbol = posSettings?.currencySymbol || '$';
  const taxes = useMemo(() => {
    if (posSettings?.taxes && posSettings.taxes.length > 0) {
      return posSettings.taxes;
    }
    if (posSettings?.defaultTaxRate) {
      return [{ id: 'default', name: 'Tax', percentage: Number(posSettings.defaultTaxRate) }];
    }
    return [];
  }, [posSettings]);

  const totalTaxPercentage = useMemo(
    () => taxes.reduce((sum, t) => sum + (Number(t.percentage) || 0), 0),
    [taxes]
  );

  const addVariantToCart = useCallback((product: PosProduct, variant: PosProductVariant) => {
    if ((variant.stock_quantity || 0) <= 0) return;
    setCart((prev) => {
      const idx = prev.findIndex((item) => item.variantId === variant.id);
      if (idx > -1) {
        const next = [...prev];
        next[idx] = { ...next[idx], qty: next[idx].qty + 1 };
        return next;
      }
      return [
        ...prev,
        {
          productId: product.id,
          variantId: variant.id,
          productName: product.name,
          variantTitle: variant.title || 'Standard',
          sku: variant.sku || `SKU-${product.id}`,
          barcode: variant.barcode || null,
          unitPrice: Number(variant.selling_price) || 0,
          unitCost: Number(variant.cost_price) || 0,
          qty: 1,
          maxStock: Number(variant.stock_quantity) || 999,
        },
      ];
    });
  }, []);

  const updateCartQty = useCallback((variantId: number, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.variantId !== variantId) return item;
          const nextQty = item.qty + delta;
          return nextQty > 0 ? { ...item, qty: nextQty } : null;
        })
        .filter(Boolean) as CartItem[]
    );
  }, []);

  const cartQtyMap = useMemo(() => {
    const map: Record<number, number> = {};
    for (const item of cart) {
      map[item.variantId] = item.qty;
    }
    return map;
  }, [cart]);

  const handleUpdateReceiptItemQty = (index: number, newQty: number) => {
    setCart((prev) => {
      if (newQty <= 0) return prev.filter((_, i) => i !== index);
      const next = [...prev];
      next[index] = { ...next[index], qty: newQty };
      return next;
    });
  };

  const handleRemoveReceiptItem = (index: number) => {
    setCart((prev) => prev.filter((_, i) => i !== index));
  };

  const totalItemsCount = useMemo(
    () => cart.reduce((sum, item) => sum + item.qty, 0),
    [cart]
  );

  const subtotal = useMemo(
    () => cart.reduce((sum, item) => sum + item.unitPrice * item.qty, 0),
    [cart]
  );

  const taxAmount = (subtotal * totalTaxPercentage) / 100;
  const grandTotal = subtotal + taxAmount;

  const currentReceiptData: PosReceiptData = useMemo(
    () => ({
      orderNumber: pendingOrder?.order_number || '#DRAFT-SALE',
      title: 'Tax Invoice / Current Sale',
      date: new Date(),
      registerLabel: 'Terminal #01 (Active)',
      cashierName: effectiveCashier,
      customerName,
      customerPhone: customerPhone || null,
      customerEmail: customerEmail || null,
      items: cart.map((item) => ({
        id: item.variantId,
        name: item.productName,
        variantTitle: item.variantTitle,
        sku: item.sku,
        barcode: item.barcode,
        price: item.unitPrice,
        qty: item.qty,
        total: item.unitPrice * item.qty,
      })),
      subtotal,
      discountTotal: 0,
      taxTotal: taxAmount,
      taxes: taxes.map((t) => ({
        id: t.id,
        name: t.name,
        percentage: t.percentage,
        amount: (subtotal * (Number(t.percentage) || 0)) / 100,
      })),
      grandTotal,
      paymentMode: selectedTender,
      paymentReference: selectedTender === 'UPI' ? posSettings?.upiId : undefined,
    }),
    [
      effectiveCashier,
      customerName,
      customerPhone,
      customerEmail,
      cart,
      subtotal,
      taxAmount,
      taxes,
      grandTotal,
      selectedTender,
      posSettings?.upiId,
      pendingOrder?.order_number,
    ]
  );

  const buildOrderPayload = (status: 'pending' | 'completed') => ({
    customer_name: customerName.trim() || 'Walk-in Customer',
    customer_phone: customerPhone.trim() || undefined,
    customer_email: customerEmail.trim() || undefined,
    register_label: 'Mobile POS',
    subtotal: Number(subtotal.toFixed(2)),
    discount_total: 0,
    tax_total: Number(taxAmount.toFixed(2)),
    grand_total: Number(grandTotal.toFixed(2)),
    payment_mode: selectedTender,
    payment_amount: Number(grandTotal.toFixed(2)),
    payment_reference: selectedTender === 'UPI' ? posSettings?.upiId : undefined,
    status,
    items: cart.map((item) => ({
      variant_id: item.variantId,
      item_name:
        item.variantTitle &&
        item.variantTitle !== 'Default' &&
        item.variantTitle !== 'Standard'
          ? `${item.productName} (${item.variantTitle})`
          : item.productName,
      sku: item.sku,
      quantity: item.qty,
      unit_price: item.unitPrice,
      unit_cost: item.unitCost,
      discount_amount: 0,
      tax_amount: Number(
        ((item.unitPrice * item.qty * totalTaxPercentage) / 100).toFixed(2)
      ),
      total_amount: Number((item.unitPrice * item.qty).toFixed(2)),
    })),
  });

  // Print / Share / WhatsApp creates a Pending Order (for a real INV-#) and keeps modal open
  const handleShareOrPrintPending = async (
    action: 'print' | 'share_pdf' | 'whatsapp'
  ) => {
    if (cart.length === 0 || createOrder.isPending || markOrderPaid.isPending) return;
    const phoneToSend = customerPhone.trim();
    const storeName = posSettings?.storeName || 'moneylog POS';

    try {
      let targetOrder = pendingOrder;
      if (!targetOrder) {
        targetOrder = await createOrder.mutateAsync(buildOrderPayload('pending'));
        setPendingOrder(targetOrder);
        Toast.show({
          type: 'info',
          text1: `Order #${targetOrder.order_number} saved as Pending`,
        });
      }

      if (action === 'print' && targetOrder?.id) {
        const html = await fetchOrderReceiptHtml(targetOrder.id);
        await Print.printAsync({ html });
      } else if (action === 'share_pdf' && targetOrder?.id) {
        const html = await fetchOrderReceiptHtml(targetOrder.id);
        const { uri } = await Print.printToFileAsync({ html });
        if (await Sharing.isAvailableAsync()) {
          await Sharing.shareAsync(uri, {
            mimeType: 'application/pdf',
            UTI: 'com.adobe.pdf',
            dialogTitle: `Share Receipt ${targetOrder.order_number || ''}`,
          });
        } else {
          Toast.show({ type: 'error', text1: 'Sharing is not available on this device' });
        }
      } else if (action === 'whatsapp' && phoneToSend) {
        const link = targetOrder?.id ? await createReceiptShareLink(targetOrder.id) : null;
        const message = buildReceiptShareMessage({
          storeName,
          orderNumber: targetOrder?.order_number,
          date: targetOrder?.created_at || new Date(),
          customerName: customerName.trim() || 'Walk-in Customer',
          paymentMode: selectedTender,
          items: cart.map((item) => ({
            name: `${item.productName}${
              item.variantTitle &&
              item.variantTitle !== 'Default' &&
              item.variantTitle !== 'Standard'
                ? ` (${item.variantTitle})`
                : ''
            }`,
            qty: item.qty,
            unitPrice: item.unitPrice,
            total: item.unitPrice * item.qty,
          })),
          currencySymbol,
          subtotal,
          tax: taxAmount,
          total: grandTotal,
          totalLabel: 'Total Payable',
          link: link?.pdfUrl,
        });
        const opened = await openWhatsAppWithMessage(phoneToSend, message);
        if (!opened) {
          Toast.show({ type: 'error', text1: 'Could not open WhatsApp' });
        }
      }
    } catch (err: any) {
      Toast.show({
        type: 'error',
        text1: err?.response?.data?.error || err?.message || 'Failed to prepare receipt',
      });
    }
  };

  // Final Confirmation: marks pending order paid OR creates completed order directly
  const handleCompleteSale = async () => {
    if (cart.length === 0 || createOrder.isPending || markOrderPaid.isPending) return;

    try {
      let result: PosOrder;
      if (pendingOrder) {
        result = await markOrderPaid.mutateAsync({
          id: pendingOrder.id,
          payment_mode: selectedTender,
          payment_amount: Number(grandTotal.toFixed(2)),
          payment_reference: selectedTender === 'UPI' ? posSettings?.upiId : undefined,
        });
      } else {
        result = await createOrder.mutateAsync(buildOrderPayload('completed'));
      }

      setCart([]);
      setPendingOrder(null);
      setCustomerName('Walk-in Customer');
      setCustomerPhone('');
      setCustomerEmail('');
      setIsTicketOpen(false);
      Toast.show({
        type: 'success',
        text1: `Order #${result?.order_number || ''} completed!`,
      });
    } catch (err: any) {
      Toast.show({
        type: 'error',
        text1: err?.response?.data?.error || 'Failed to complete sale',
      });
    }
  };

  const renderProductItem = useCallback(
    ({ item }: { item: PosProduct }) => (
      <PosProductCard
        product={item}
        currencySymbol={currencySymbol}
        cartQtyMap={cartQtyMap}
        onAdd={addVariantToCart}
        onUpdateQty={updateCartQty}
      />
    ),
    [currencySymbol, cartQtyMap, addVariantToCart, updateCartQty]
  );

  return (
    <View className="flex-1 bg-slate-50">
      {/* Search + Category Filters */}
      <View className="px-4 pt-3 pb-2 bg-white border-b border-slate-100">
        <SearchBar
          onSearch={(q) => setDebouncedSearch(q.trim())}
          debounceMs={300}
          placeholder="Search products, SKU, or barcode..."
        />

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          className="mt-2.5"
        >
          <View className="flex-row gap-2 pb-1">
            <TouchableOpacity
              onPress={() => setSelectedCategoryId('all')}
              activeOpacity={0.8}
              className={`px-3.5 py-1.5 rounded-full border ${
                selectedCategoryId === 'all'
                  ? 'bg-[#159A1D] border-[#159A1D]'
                  : 'bg-slate-50 border-slate-200'
              }`}
            >
              <Text
                className={`text-xs font-bold ${
                  selectedCategoryId === 'all' ? 'text-white' : 'text-slate-600'
                }`}
              >
                All
              </Text>
            </TouchableOpacity>

            {categories.map((cat) => {
              const active = selectedCategoryId === cat.id;
              return (
                <TouchableOpacity
                  key={cat.id}
                  onPress={() => setSelectedCategoryId(cat.id)}
                  activeOpacity={0.8}
                  className={`px-3.5 py-1.5 rounded-full border ${
                    active
                      ? 'bg-[#159A1D] border-[#159A1D]'
                      : 'bg-slate-50 border-slate-200'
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

      {/* Product & Variant Listing */}
      {isLoading && products.length === 0 ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color="#159A1D" />
        </View>
      ) : (
        <FlatList
          data={products}
          keyExtractor={(item) => String(item.id)}
          initialNumToRender={6}
          maxToRenderPerBatch={6}
          windowSize={5}
          removeClippedSubviews={Platform.OS === 'android'}
          contentContainerStyle={{
            padding: 16,
            paddingBottom: cart.length > 0 ? 84 : 24,
          }}
          refreshControl={
            <RefreshControl
              refreshing={isRefetching && !isLoading}
              onRefresh={refetch}
              tintColor="#159A1D"
            />
          }
          onEndReached={() => {
            if (hasNextPage && !isFetchingNextPage) {
              fetchNextPage();
            }
          }}
          onEndReachedThreshold={0.4}
          ListEmptyComponent={
            <View className="bg-white rounded-2xl border border-slate-100 p-8 items-center mt-4">
              <Ionicons name="storefront-outline" size={32} color="#94A3B8" />
              <Text className="text-sm font-bold text-slate-700 mt-3">
                No products found
              </Text>
              <Text className="text-xs text-slate-400 text-center mt-1">
                {debouncedSearch
                  ? 'Try a different product name, SKU, or barcode.'
                  : 'Add active products in POS to start selling.'}
              </Text>
            </View>
          }
          ListFooterComponent={
            isFetchingNextPage ? (
              <ActivityIndicator color="#159A1D" className="my-4" />
            ) : null
          }
          renderItem={renderProductItem}
        />
      )}

      {/* Compact Sticky Bottom Cart Bar */}
      {cart.length > 0 && (
        <View className="absolute left-4 right-4 bottom-3 bg-slate-900 rounded-xl px-3.5 py-2.5 flex-row items-center justify-between shadow-lg">
          <View className="flex-row items-center gap-2">
            <View className="px-2 py-0.5 rounded-md bg-white/15">
              <Text className="text-[11px] font-bold text-white">
                {cart.length} {cart.length === 1 ? 'var' : 'vars'} • {totalItemsCount}{' '}
                {totalItemsCount === 1 ? 'item' : 'items'}
              </Text>
            </View>
            <Text className="text-sm font-black text-white">
              {currencySymbol}
              {grandTotal.toFixed(2)}
            </Text>
          </View>

          <TouchableOpacity
            onPress={() => setIsTicketOpen(true)}
            activeOpacity={0.85}
            className="bg-[#159A1D] px-3.5 py-2 rounded-lg flex-row items-center gap-1.5"
          >
            <Text className="text-xs font-extrabold text-white">View Ticket</Text>
            <Ionicons name="receipt-outline" size={14} color="#FFFFFF" />
          </TouchableOpacity>
        </View>
      )}

      {/* Interactive Receipt & Payment Controls Modal (Matches Web Right Column) */}
      <Modal
        visible={isTicketOpen}
        animationType="slide"
        transparent
        onRequestClose={() => setIsTicketOpen(false)}
      >
        <View className="flex-1 justify-end bg-slate-900/50">
          <View
            className="bg-slate-50 rounded-t-3xl px-4 pt-4 max-h-[90%]"
            style={{ paddingBottom: Math.max(insets.bottom, 16) + 8 }}
          >
            <View className="flex-row items-center justify-between mb-3 px-1">
              <Text className="text-base font-extrabold text-slate-900">
                Current Sale Receipt
              </Text>
              <TouchableOpacity
                onPress={() => setIsTicketOpen(false)}
                className="p-1.5 rounded-full bg-white border border-slate-200"
              >
                <Ionicons name="close" size={18} color="#0F172A" />
              </TouchableOpacity>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{ paddingBottom: 8 }}
            >
              {/* Live Thermal Receipt */}
              <PosReceipt
                data={currentReceiptData}
                settings={posSettings}
                mode="interactive"
                onEditCustomer={() => setIsCustomerModalOpen(true)}
                onUpdateQty={handleUpdateReceiptItemQty}
                onRemoveItem={handleRemoveReceiptItem}
              />

              {/* Compact Payment & Action Controls Card */}
              <View className="bg-white border border-slate-200 rounded-2xl p-3 mt-2.5 mb-1 shadow-sm">
                <View className="mb-2.5">
                  <Text className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">
                    Payment Method
                  </Text>
                  <View className="flex-row gap-2">
                    {TENDERS.map(({ mode, icon }) => {
                      const active = selectedTender === mode;
                      return (
                        <TouchableOpacity
                          key={mode}
                          onPress={() => setSelectedTender(mode)}
                          activeOpacity={0.8}
                          className={`flex-1 py-2 rounded-xl border flex-row items-center justify-center gap-1.5 ${
                            active
                              ? 'border-[#159A1D] bg-emerald-50/80'
                              : 'border-slate-200 bg-white'
                          }`}
                        >
                          <Ionicons
                            name={icon}
                            size={14}
                            color={active ? '#159A1D' : '#475569'}
                          />
                          <Text
                            className={`text-xs font-bold ${
                              active ? 'text-[#159A1D]' : 'text-slate-600'
                            }`}
                          >
                            {mode}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>

                {pendingOrder && (
                  <View className="mb-3 px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 flex-row items-center justify-between">
                    <Text className="text-xs font-bold text-amber-800">
                      Pending Payment • {pendingOrder.order_number}
                    </Text>
                    <Text className="text-[11px] font-medium text-amber-700">
                      Awaiting confirmation
                    </Text>
                  </View>
                )}

                <View className="flex-row items-center gap-2 mb-2.5">
                  <TouchableOpacity
                    disabled={cart.length === 0 || createOrder.isPending || markOrderPaid.isPending}
                    onPress={() => handleShareOrPrintPending('print')}
                    activeOpacity={0.85}
                    className={`flex-1 py-2.5 rounded-xl border border-slate-200 bg-white flex-row items-center justify-center gap-1.5 ${
                      cart.length === 0 ? 'opacity-40' : ''
                    }`}
                  >
                    <Ionicons name="print-outline" size={15} color="#0F172A" />
                    <Text className="text-xs font-bold text-slate-800">Print / PDF</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    disabled={cart.length === 0 || createOrder.isPending || markOrderPaid.isPending}
                    onPress={() => handleShareOrPrintPending('share_pdf')}
                    activeOpacity={0.85}
                    className={`flex-1 py-2.5 rounded-xl bg-slate-900 flex-row items-center justify-center gap-1.5 ${
                      cart.length === 0 ? 'opacity-40' : ''
                    }`}
                  >
                    <Ionicons name="download-outline" size={15} color="#FFFFFF" />
                    <Text className="text-xs font-bold text-white">Share PDF</Text>
                  </TouchableOpacity>

                  {Boolean(customerPhone.trim()) && (
                    <TouchableOpacity
                      disabled={cart.length === 0 || createOrder.isPending || markOrderPaid.isPending}
                      onPress={() => handleShareOrPrintPending('whatsapp')}
                      activeOpacity={0.85}
                      className={`flex-1 py-2.5 rounded-xl border border-emerald-200 bg-emerald-50 flex-row items-center justify-center gap-1.5 ${
                        cart.length === 0 ? 'opacity-40' : ''
                      }`}
                    >
                      <Ionicons name="logo-whatsapp" size={15} color="#159A1D" />
                      <Text className="text-xs font-extrabold text-[#159A1D]">
                        WhatsApp
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>

                <View className="flex-row items-center gap-2 pt-1">
                  <TouchableOpacity
                    disabled={cart.length === 0 || createOrder.isPending || markOrderPaid.isPending}
                    onPress={() => {
                      setCart([]);
                      setPendingOrder(null);
                      setCustomerName('Walk-in Customer');
                      setCustomerPhone('');
                      setCustomerEmail('');
                      setIsTicketOpen(false);
                    }}
                    activeOpacity={0.8}
                    className={`px-3.5 py-3 rounded-xl border border-rose-200 bg-rose-50/70 flex-row items-center justify-center gap-1.5 ${
                      cart.length === 0 ? 'opacity-40' : ''
                    }`}
                  >
                    <Ionicons name="trash-outline" size={15} color="#E11D48" />
                    <Text className="text-xs font-bold text-rose-600">Clear</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    disabled={cart.length === 0 || createOrder.isPending || markOrderPaid.isPending}
                    onPress={handleCompleteSale}
                    activeOpacity={0.85}
                    className={`flex-1 py-3 rounded-xl flex-row items-center justify-center gap-1.5 ${
                      cart.length === 0 ? 'bg-slate-300' : 'bg-[#159A1D]'
                    }`}
                  >
                    {createOrder.isPending || markOrderPaid.isPending ? (
                      <ActivityIndicator color="#FFFFFF" />
                    ) : (
                      <>
                        <Ionicons name="checkmark-circle-outline" size={17} color="#FFFFFF" />
                        <Text className="text-xs font-extrabold text-white">
                          Confirm & Complete Sale ({currencySymbol}
                          {grandTotal.toFixed(2)})
                        </Text>
                      </>
                    )}
                  </TouchableOpacity>
                </View>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Customer Details Modal (Triggered by Receipt Pencils) */}
      <Modal
        visible={isCustomerModalOpen}
        animationType="fade"
        transparent
        onRequestClose={() => setIsCustomerModalOpen(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          className="flex-1 justify-center bg-slate-900/50 px-5"
        >
          <View className="bg-white rounded-3xl p-5 shadow-2xl border border-slate-100">
            <View className="flex-row items-center justify-between mb-4">
              <Text className="text-base font-extrabold text-slate-900">
                Customer Details
              </Text>
              <TouchableOpacity
                onPress={() => setIsCustomerModalOpen(false)}
                className="p-1.5 rounded-full bg-slate-100"
              >
                <Ionicons name="close" size={18} color="#0F172A" />
              </TouchableOpacity>
            </View>

            <Text className="text-xs font-bold text-slate-600 mb-1">
              Customer Name
            </Text>
            <View className="flex-row gap-2 mb-3">
              <TextInput
                value={customerName}
                onChangeText={setCustomerName}
                placeholder="Walk-in Customer"
                placeholderTextColor="#94A3B8"
                className="flex-1 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-slate-900"
              />
              <TouchableOpacity
                onPress={() => setCustomerName('Walk-in Customer')}
                className="px-3 rounded-xl border border-slate-200 items-center justify-center bg-slate-50"
              >
                <Text className="text-xs font-bold text-slate-700">Walk-in</Text>
              </TouchableOpacity>
            </View>

            <Text className="text-xs font-bold text-slate-600 mb-1">
              Phone (Optional)
            </Text>
            <TextInput
              value={customerPhone}
              onChangeText={setCustomerPhone}
              keyboardType="phone-pad"
              placeholder="+00 000 000 0000"
              placeholderTextColor="#94A3B8"
              className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 mb-3"
            />

            <Text className="text-xs font-bold text-slate-600 mb-1">
              Email (Optional)
            </Text>
            <TextInput
              value={customerEmail}
              onChangeText={setCustomerEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              placeholder="example@gmail.com"
              placeholderTextColor="#94A3B8"
              className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 mb-4"
            />

            <TouchableOpacity
              onPress={() => setIsCustomerModalOpen(false)}
              activeOpacity={0.85}
              className="bg-[#159A1D] rounded-xl py-3 items-center justify-center"
            >
              <Text className="text-sm font-bold text-white">Save Details</Text>
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}
