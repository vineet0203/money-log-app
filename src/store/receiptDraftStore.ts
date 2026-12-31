import { create } from 'zustand';
import type * as ImagePicker from 'expo-image-picker';
import type { ScanReceiptResponse } from '../api/receipts';

export interface ReceiptReviewDraft {
  receiptId: number;
  merchantName: string;
  amount: string;
  receiptDate: string;
  receiptTime?: string;
  type: 'expense' | 'income';
  categoryId: number | null;
  createSuggestedCat: boolean;
  suggestedCatName: string;
  suggestedCatColor: string;
  paymentMethod: string;
  isCustomPaymentMethod: boolean;
  notes: string;
  duplicateConfirmed: boolean;
}

interface ReceiptDraftState {
  pendingAsset: ImagePicker.ImagePickerAsset | null;
  localPreviewUri: string | null;
  scanResult: ScanReceiptResponse | null;
  reviewDraft: ReceiptReviewDraft | null;
  setPendingAsset: (asset: ImagePicker.ImagePickerAsset | null) => void;
  setLocalPreviewUri: (uri: string | null) => void;
  setScanResult: (result: ScanReceiptResponse | null) => void;
  setReviewDraft: (draft: ReceiptReviewDraft | null) => void;
  clearReview: () => void;
}

/**
 * In-memory draft store for the active receipt scan/review session.
 * Persists across phone lock/unlock and screen remounts while the app stays open,
 * and resets cleanly when the app is closed and reopened.
 */
export const useReceiptDraftStore = create<ReceiptDraftState>((set) => ({
  pendingAsset: null,
  localPreviewUri: null,
  scanResult: null,
  reviewDraft: null,
  setPendingAsset: (pendingAsset) => set({ pendingAsset }),
  setLocalPreviewUri: (localPreviewUri) => set({ localPreviewUri }),
  setScanResult: (scanResult) => set({ scanResult }),
  setReviewDraft: (reviewDraft) => set({ reviewDraft }),
  clearReview: () => set({ scanResult: null, reviewDraft: null, localPreviewUri: null }),
}));
