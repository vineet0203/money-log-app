import React from 'react';
import { View, Text, Image, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { PosOrderReceiptConfig, PosSettingsData } from '../../api/pos';
import { resolveMediaUrl } from '../../utils/media';
import { formatDate } from '../../utils/date';

export interface PosReceiptLineItem {
  id?: string | number;
  name: string;
  variantTitle?: string;
  sku?: string;
  barcode?: string | null;
  qty: number;
  price: number;
  total?: number;
}

export interface PosReceiptData {
  orderNumber?: string;
  title?: string;
  date?: string | Date;
  registerLabel?: string;
  cashierName?: string;
  customerName?: string;
  customerPhone?: string | null;
  customerEmail?: string | null;
  items: PosReceiptLineItem[];
  subtotal: number;
  discountTotal?: number;
  taxTotal?: number;
  taxes?: Array<{ id?: string; name: string; percentage: number | string; amount?: number }>;
  grandTotal: number;
  paymentMode?: string;
  paymentReference?: string;
  cashTendered?: number;
  changeDue?: number;
}

interface PosReceiptProps {
  data: PosReceiptData;
  settings?: PosOrderReceiptConfig | PosSettingsData | null;
  mode?: 'interactive' | 'static';
  onEditCustomer?: () => void;
  onUpdateQty?: (idx: number, newQty: number) => void;
  onRemoveItem?: (idx: number) => void;
}

export default function PosReceipt({
  data,
  settings: rawSettings,
  mode = 'static',
  onEditCustomer,
  onUpdateQty,
  onRemoveItem,
}: PosReceiptProps) {
  const settings = (rawSettings || {}) as PosOrderReceiptConfig & PosSettingsData;
  const isInteractive = mode === 'interactive';
  const currencySymbol = settings.currencySymbol || '$';

  const fullAddress = [
    settings.addressLine1,
    settings.addressLine2,
    [settings.city, settings.state, settings.postalCode].filter(Boolean).join(', '),
  ]
    .filter(Boolean)
    .join(', ');

  const displayDate = data.date ? formatDate(data.date) : formatDate(new Date());
  const storeLogoUri = resolveMediaUrl(settings.storeLogoUrl);
  const upiQrUri = resolveMediaUrl(settings.upiQrImageUrl);

  const showCashier = settings.showCashierName !== false;
  const showCustomer = settings.showCustomerInfo !== false;
  const showTaxBreakdown = settings.showTaxBreakdown !== false;
  const showUpiQr = settings.showUpiQrOnReceipt !== false && Boolean(settings.upiId);

  const taxesList =
    data.taxes && data.taxes.length > 0
      ? data.taxes
      : settings.taxes && settings.taxes.length > 0
      ? settings.taxes
      : [];

  return (
    <View className="bg-white border border-slate-200 rounded-2xl p-5 w-full shadow-sm">
      {/* Header Section: Logo, Branding & Store Details */}
      <View className="items-center mb-3">
        <View className="items-center justify-center mb-2">
          {storeLogoUri ? (
            <Image
              source={{ uri: storeLogoUri }}
              style={{ width: 120, height: 48 }}
              resizeMode="contain"
            />
          ) : (
            <View className="w-10 h-10 border-t-2 border-b-2 border-amber-500 items-center justify-center bg-amber-50/40">
              <Text className="text-xl font-bold text-[#001c38]">
                {settings.storeLogoInitial || 'M'}
              </Text>
            </View>
          )}
        </View>

        <Text className="text-base font-extrabold tracking-wider text-[#001c38] uppercase text-center">
          {settings.storeName || 'moneylog POS'}
        </Text>

        {settings.storeTagline ? (
          <Text className="text-[10px] tracking-widest text-amber-600 uppercase font-semibold mt-0.5 text-center">
            {settings.storeTagline}
          </Text>
        ) : null}

        <View className="mt-2 items-center space-y-0.5">
          {fullAddress ? (
            <Text className="text-[10px] text-slate-600 text-center leading-snug">
              {fullAddress}
            </Text>
          ) : null}
          {(settings.phone || settings.email) && (
            <Text className="text-[9.5px] text-slate-600 text-center">
              {[settings.phone ? `Tel: ${settings.phone}` : null, settings.email]
                .filter(Boolean)
                .join(' • ')}
            </Text>
          )}
          {settings.gstTaxNumber ? (
            <Text className="text-[10px] font-semibold text-slate-700 text-center">
              Tax / GST: {settings.gstTaxNumber}
            </Text>
          ) : null}
        </View>

        {settings.receiptHeaderNote ? (
          <View className="flex-row items-center justify-center gap-2 my-2">
            <View className="w-8 h-[1px] bg-amber-200" />
            <Text className="text-[9.5px] text-amber-600 italic font-medium">
              {settings.receiptHeaderNote}
            </Text>
            <View className="w-8 h-[1px] bg-amber-200" />
          </View>
        ) : null}

        <View className="mt-1.5 px-3 py-1 border border-slate-300 bg-slate-50">
          <Text className="font-bold uppercase tracking-widest text-[11px] text-[#001c38]">
            {data.title || 'Tax Invoice / Receipt'}
          </Text>
        </View>
      </View>

      {/* Invoice Metadata (Receipt No, Register, Time, Cashier, Customer) */}
      <View className="border-t border-b border-dashed border-slate-300 py-2.5 mb-3 space-y-1">
        <View className="flex-row justify-between items-center">
          <Text className="text-[10.5px] text-slate-500">Invoice #:</Text>
          <Text className="text-[10.5px] font-bold text-slate-800 font-mono">
            {data.orderNumber || '#DRAFT-SALE'}
          </Text>
        </View>

        <View className="flex-row justify-between items-center">
          <Text className="text-[10.5px] text-slate-500">Register:</Text>
          <Text className="text-[10.5px] font-medium text-slate-800">
            {data.registerLabel || 'Terminal #01'}
          </Text>
        </View>

        <View className="flex-row justify-between items-center">
          <Text className="text-[10.5px] text-slate-500">Date & Time:</Text>
          <Text className="text-[10.5px] font-medium text-slate-700">
            {displayDate}
          </Text>
        </View>

        {showCashier && (
          <View className="flex-row justify-between items-center">
            <Text className="text-[10.5px] text-slate-500">Cashier:</Text>
            <Text className="text-[10.5px] text-slate-800">
              {data.cashierName || settings.cashierName || 'Store Staff'}
            </Text>
          </View>
        )}

        {showCustomer && (
          <View className="pt-1 mt-0.5 border-t border-slate-100 space-y-1">
            <View className="flex-row justify-between items-center">
              <Text className="text-[10.5px] text-slate-500">Customer:</Text>
              {isInteractive && onEditCustomer ? (
                <TouchableOpacity
                  onPress={onEditCustomer}
                  activeOpacity={0.7}
                  className="flex-row items-center gap-1"
                >
                  <Ionicons name="person-outline" size={11} color="#159A1D" />
                  <Text className="text-[10.5px] font-semibold text-[#159A1D]">
                    {data.customerName || 'Walk-in Customer'}
                  </Text>
                  <Ionicons name="pencil" size={10} color="#159A1D" />
                </TouchableOpacity>
              ) : (
                <Text className="text-[10.5px] font-semibold text-slate-800">
                  {data.customerName || 'Walk-in Customer'}
                </Text>
              )}
            </View>

            {isInteractive && onEditCustomer ? (
              <View className="flex-row justify-between items-center">
                <Text className="text-[10px] text-slate-400">Phone:</Text>
                <TouchableOpacity
                  onPress={onEditCustomer}
                  activeOpacity={0.7}
                  className="flex-row items-center gap-1"
                >
                  <Ionicons
                    name="call-outline"
                    size={10}
                    color={data.customerPhone ? '#159A1D' : '#94A3B8'}
                  />
                  <Text
                    className={`text-[10px] font-mono ${
                      data.customerPhone
                        ? 'font-semibold text-[#159A1D]'
                        : 'text-slate-400 italic'
                    }`}
                  >
                    {data.customerPhone || '+00 000 000 0000'}
                  </Text>
                  <Ionicons
                    name="pencil"
                    size={9}
                    color={data.customerPhone ? '#159A1D' : '#94A3B8'}
                  />
                </TouchableOpacity>
              </View>
            ) : (
              data.customerPhone && (
                <View className="flex-row justify-between items-center">
                  <Text className="text-[10px] text-slate-400">Phone:</Text>
                  <Text className="text-[10px] font-mono text-slate-700">
                    {data.customerPhone}
                  </Text>
                </View>
              )
            )}

            {isInteractive && onEditCustomer ? (
              <View className="flex-row justify-between items-center">
                <Text className="text-[10px] text-slate-400">Email:</Text>
                <TouchableOpacity
                  onPress={onEditCustomer}
                  activeOpacity={0.7}
                  className="flex-row items-center gap-1 max-w-[200px]"
                >
                  <Ionicons
                    name="mail-outline"
                    size={10}
                    color={data.customerEmail ? '#159A1D' : '#94A3B8'}
                  />
                  <Text
                    numberOfLines={1}
                    className={`text-[10px] ${
                      data.customerEmail
                        ? 'font-semibold text-[#159A1D]'
                        : 'text-slate-400 italic'
                    }`}
                  >
                    {data.customerEmail || 'example@gmail.com'}
                  </Text>
                  <Ionicons
                    name="pencil"
                    size={9}
                    color={data.customerEmail ? '#159A1D' : '#94A3B8'}
                  />
                </TouchableOpacity>
              </View>
            ) : (
              data.customerEmail && (
                <View className="flex-row justify-between items-center">
                  <Text className="text-[10px] text-slate-400">Email:</Text>
                  <Text className="text-[10px] text-slate-700" numberOfLines={1}>
                    {data.customerEmail}
                  </Text>
                </View>
              )
            )}
          </View>
        )}
      </View>

      {/* Line Items Table */}
      <View className="mb-3">
        <View className="flex-row bg-slate-100 py-1.5 px-2 rounded-sm mb-1.5 items-center">
          <Text className="w-6 text-[10px] font-bold uppercase text-slate-700">#</Text>
          <Text className="flex-1 text-[10px] font-bold uppercase text-slate-700">
            Item
          </Text>
          <Text className="w-16 text-[10px] font-bold uppercase text-slate-700 text-center">
            Qty
          </Text>
          <Text className="w-16 text-[10px] font-bold uppercase text-slate-700 text-right">
            Total
          </Text>
        </View>

        {data.items.length === 0 ? (
          <View className="py-6 items-center">
            <Text className="text-[11px] text-slate-400 italic">
              No items in current ticket
            </Text>
          </View>
        ) : (
          <View className="divide-y divide-slate-100 px-0.5">
            {data.items.map((item, idx) => (
              <View
                key={item.id ?? idx}
                className="flex-row items-start py-1.5"
              >
                <Text className="w-6 text-[10px] text-slate-400">{idx + 1}</Text>
                <View className="flex-1 pr-1.5">
                  <Text className="text-[11px] font-semibold text-slate-800 leading-tight">
                    {item.name}
                    {item.variantTitle &&
                    item.variantTitle !== 'Default' &&
                    item.variantTitle !== 'Standard'
                      ? ` (${item.variantTitle})`
                      : ''}
                  </Text>
                  <Text className="text-[9.5px] text-slate-400 font-mono mt-0.5">
                    @ {currencySymbol}
                    {Number(item.price || 0).toFixed(2)}
                    {item.barcode ? ` • ${item.barcode}` : ''}
                  </Text>
                </View>

                <View className="w-16 items-center justify-center">
                  {isInteractive && (onUpdateQty || onRemoveItem) ? (
                    <View className="flex-row items-center gap-1">
                      <TouchableOpacity
                        onPress={() => {
                          if (item.qty <= 1 && onRemoveItem) onRemoveItem(idx);
                          else if (onUpdateQty) onUpdateQty(idx, item.qty - 1);
                        }}
                        className="w-5 h-5 rounded bg-slate-100 items-center justify-center"
                      >
                        <Ionicons
                          name={item.qty <= 1 ? 'trash-outline' : 'remove'}
                          size={11}
                          color="#475569"
                        />
                      </TouchableOpacity>
                      <Text className="text-[11px] font-bold text-slate-800 min-w-[14px] text-center">
                        {item.qty}
                      </Text>
                      <TouchableOpacity
                        onPress={() => onUpdateQty && onUpdateQty(idx, item.qty + 1)}
                        className="w-5 h-5 rounded bg-slate-100 items-center justify-center"
                      >
                        <Ionicons name="add" size={11} color="#475569" />
                      </TouchableOpacity>
                    </View>
                  ) : (
                    <Text className="text-[11px] font-bold text-slate-700">
                      {item.qty}
                    </Text>
                  )}
                </View>

                <Text className="w-16 text-[11px] font-bold text-slate-900 font-mono text-right">
                  {currencySymbol}
                  {Number(
                    item.total !== undefined ? item.total : item.price * item.qty
                  ).toFixed(2)}
                </Text>
              </View>
            ))}
          </View>
        )}
      </View>

      {/* Calculation Totals */}
      <View className="border-t border-dashed border-slate-300 pt-2.5 mb-3 space-y-1">
        <View className="flex-row justify-between">
          <Text className="text-[11px] text-slate-600">Subtotal:</Text>
          <Text className="text-[11px] font-mono text-slate-700">
            {currencySymbol}
            {Number(data.subtotal || 0).toFixed(2)}
          </Text>
        </View>

        {Number(data.discountTotal || 0) > 0 && (
          <View className="flex-row justify-between">
            <Text className="text-[11px] text-emerald-600">Discount Total:</Text>
            <Text className="text-[11px] font-mono text-emerald-600">
              -{currencySymbol}
              {Number(data.discountTotal || 0).toFixed(2)}
            </Text>
          </View>
        )}

        {showTaxBreakdown && taxesList.length > 0 ? (
          taxesList.map((t, i) => {
            const taxRate = Number(t.percentage) || 0;
            const lineAmount =
              t.amount !== undefined
                ? Number(t.amount)
                : (Number(data.subtotal || 0) * taxRate) / 100;
            return (
              <View key={t.id || i} className="flex-row justify-between">
                <Text className="text-[10px] text-slate-500">
                  {t.name || 'Tax'} ({taxRate}%):
                </Text>
                <Text className="text-[10px] font-mono text-slate-500">
                  {currencySymbol}
                  {lineAmount.toFixed(2)}
                </Text>
              </View>
            );
          })
        ) : showTaxBreakdown && Number(data.taxTotal || 0) > 0 ? (
          <View className="flex-row justify-between">
            <Text className="text-[10px] text-slate-500">Tax:</Text>
            <Text className="text-[10px] font-mono text-slate-500">
              {currencySymbol}
              {Number(data.taxTotal || 0).toFixed(2)}
            </Text>
          </View>
        ) : null}

        <View className="flex-row justify-between pt-2 mt-1 border-t border-slate-300 items-center">
          <Text className="text-[13px] font-extrabold text-slate-900">
            TOTAL AMOUNT:
          </Text>
          <Text className="text-[14px] font-extrabold font-mono text-[#001c38]">
            {currencySymbol}
            {Number(data.grandTotal || 0).toFixed(2)}
          </Text>
        </View>
      </View>

      {/* Payment Tender Breakdown */}
      {data.paymentMode ? (
        <View className="border-t border-dashed border-slate-300 bg-slate-50 p-2.5 rounded-lg mb-3 space-y-1">
          <View className="flex-row justify-between items-center">
            <Text className="text-[10.5px] font-semibold text-slate-500">
              Tender Mode:
            </Text>
            <Text className="text-[10.5px] font-bold text-slate-800">
              {data.paymentMode}
            </Text>
          </View>

          {data.paymentReference ? (
            <View className="flex-row justify-between items-center">
              <Text className="text-[9.5px] text-slate-500">Reference:</Text>
              <Text className="text-[9.5px] font-mono text-slate-600" numberOfLines={1}>
                {data.paymentReference}
              </Text>
            </View>
          ) : null}
        </View>
      ) : null}

      {/* Digital Payments & QR Code Box */}
      {showUpiQr && (
        <View className="bg-slate-50 border border-slate-200 rounded-lg p-2.5 mb-3">
          <View className="flex-row items-center justify-between mb-1.5">
            <View className="flex-row items-center gap-1">
              <Text className="italic font-bold text-slate-900 text-xs">PAY</Text>
              <Text className="text-[10px] font-semibold text-slate-700 ml-1">
                Scan & Pay
              </Text>
            </View>
            <Text className="text-[8.5px] text-slate-400 uppercase">
              Instant Payment
            </Text>
          </View>

          <View className="flex-row items-center gap-2.5">
            <View className="bg-white p-1 border border-slate-200 rounded">
              {settings.upiQrType === 'custom' && upiQrUri ? (
                <Image
                  source={{ uri: upiQrUri }}
                  style={{ width: 56, height: 56 }}
                  resizeMode="contain"
                />
              ) : (
                <View className="w-14 h-14 items-center justify-center">
                  <Ionicons name="qr-code-outline" size={46} color="#0F172A" />
                </View>
              )}
            </View>

            <View className="flex-1 space-y-1">
              <Text className="text-[9.5px] font-semibold text-slate-800" numberOfLines={1}>
                {settings.upiPayeeName || settings.storeName || 'Store Payment'}
              </Text>
              <View className="bg-white border border-slate-200 py-0.5 px-1.5 rounded">
                <Text className="font-mono font-medium text-slate-700 text-[9.5px] text-center">
                  {settings.upiId}
                </Text>
              </View>
              <Text className="text-[8px] text-slate-500 text-center">
                Apple Pay • Google Pay • Zelle • Interac
              </Text>
            </View>
          </View>
        </View>
      )}

      {/* Footer Gratitude & Return Policy */}
      <View className="border-t border-dashed border-slate-300 pt-2.5 items-center space-y-1">
        <Text className="text-amber-500 text-sm leading-none">❦</Text>
        <Text className="text-[10.5px] font-bold text-slate-800 text-center leading-snug">
          {settings.receiptFooterNote || 'Thank you for your purchase!'}
        </Text>
        {settings.returnPolicy ? (
          <Text className="text-[9px] text-slate-500 italic text-center leading-snug px-1">
            {settings.returnPolicy}
          </Text>
        ) : null}

        {/* Decorative Barcode / Order Identifier */}
        <View className="pt-2 items-center">
          <View className="flex-row h-6 items-center gap-[2px]">
            {[2, 1, 3, 1, 2, 4, 1, 3, 2, 1, 4, 2, 3, 1, 2, 4, 1, 3, 2, 1, 3].map((w, i) => (
              <View
                key={i}
                className="bg-slate-800 h-full"
                style={{ width: w }}
              />
            ))}
          </View>
          <Text className="text-[8.5px] font-mono tracking-widest text-slate-400 mt-1">
            * {data.orderNumber || 'INV-10001'} *
          </Text>
        </View>
      </View>
    </View>
  );
}
