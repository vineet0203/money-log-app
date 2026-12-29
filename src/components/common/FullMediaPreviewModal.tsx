import React, { useState } from 'react';
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  Image,
  Linking,
  Share,
  Platform,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import * as Sharing from 'expo-sharing';
import * as WebBrowser from 'expo-web-browser';
import Toast from 'react-native-toast-message';

export function getPdfViewerUri(rawUri: string | null | undefined): string | null {
  if (!rawUri) return null;
  if (Platform.OS === 'ios') return rawUri;
  if (rawUri.startsWith('http://') || rawUri.startsWith('https://')) {
    return `https://docs.google.com/gview?embedded=true&url=${encodeURIComponent(rawUri)}`;
  }
  return null;
}

interface FullMediaPreviewModalProps {
  visible: boolean;
  uri: string | null;
  downloadUri?: string | null;
  title?: string;
  isPdf?: boolean;
  onClose: () => void;
}

/**
 * Full-screen image/PDF preview modal with inline PDF rendering, download, and share actions.
 */
export default function FullMediaPreviewModal({
  visible,
  uri,
  downloadUri,
  title = 'Receipt Preview',
  isPdf = false,
  onClose,
}: FullMediaPreviewModalProps) {
  const insets = useSafeAreaInsets();
  const [pdfFailed, setPdfFailed] = useState(false);
  const effectiveDownloadUri = downloadUri || uri;
  const pdfViewerUri = isPdf ? getPdfViewerUri(effectiveDownloadUri || uri) : null;

  if (!visible || !uri) return null;

  const handleDownload = async () => {
    if (!effectiveDownloadUri) return;
    try {
      if (effectiveDownloadUri.startsWith('http://') || effectiveDownloadUri.startsWith('https://')) {
        await Linking.openURL(effectiveDownloadUri);
      } else if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(effectiveDownloadUri);
      } else {
        Toast.show({ type: 'info', text1: 'Sharing/download is unavailable on this device' });
      }
    } catch {
      try {
        await WebBrowser.openBrowserAsync(effectiveDownloadUri);
      } catch {
        Toast.show({ type: 'error', text1: 'Unable to download file' });
      }
    }
  };

  const handleShare = async () => {
    if (!effectiveDownloadUri) return;
    try {
      if (effectiveDownloadUri.startsWith('file://') && (await Sharing.isAvailableAsync())) {
        await Sharing.shareAsync(effectiveDownloadUri);
      } else {
        await Share.share({
          message: effectiveDownloadUri,
          url: effectiveDownloadUri,
        });
      }
    } catch {
      Toast.show({ type: 'error', text1: 'Unable to share file' });
    }
  };

  return (
    <Modal visible={visible} animationType="fade" onRequestClose={onClose}>
      <View className="flex-1 bg-slate-950">
        {/* Top Bar */}
        <View
          className="px-4 pb-3 flex-row items-center justify-between border-b border-white/10"
          style={{ paddingTop: Math.max(insets.top, 12) + 4 }}
        >
          <TouchableOpacity onPress={onClose} className="p-2 -ml-1 rounded-full">
            <Ionicons name="close" size={24} color="#FFFFFF" />
          </TouchableOpacity>
          <Text className="flex-1 mx-2 text-sm font-bold text-white text-center" numberOfLines={1}>
            {title}
          </Text>
          <View className="flex-row items-center gap-1">
            <TouchableOpacity onPress={handleShare} className="p-2 rounded-full">
              <Ionicons name="share-outline" size={21} color="#FFFFFF" />
            </TouchableOpacity>
            <TouchableOpacity onPress={handleDownload} className="p-2 rounded-full">
              <Ionicons name="download-outline" size={22} color="#4ADE80" />
            </TouchableOpacity>
          </View>
        </View>

        {/* Full Content */}
        <View className="flex-1 items-center justify-center p-3">
          {isPdf ? (
            pdfViewerUri && !pdfFailed ? (
              <View style={{ flex: 1, width: '100%', borderRadius: 16, overflow: 'hidden', backgroundColor: '#FFFFFF', position: 'relative' }}>
                <WebView
                  source={{ uri: pdfViewerUri }}
                  style={{ flex: 1, width: '100%', backgroundColor: '#FFFFFF' }}
                  startInLoadingState
                  cacheEnabled={false}
                  cacheMode="LOAD_NO_CACHE"
                  domStorageEnabled
                  javaScriptEnabled
                  onError={() => setPdfFailed(true)}
                  renderLoading={() => (
                    <View className="absolute inset-0 items-center justify-center bg-white px-6">
                      <ActivityIndicator size="large" color="#159A1D" />
                      <Text className="text-xs font-semibold text-slate-600 mt-3">
                        Loading PDF preview...
                      </Text>
                    </View>
                  )}
                />
                <TouchableOpacity
                  onPress={() => WebBrowser.openBrowserAsync(effectiveDownloadUri || uri)}
                  className="absolute top-3 right-3 bg-slate-900/80 px-3 py-1.5 rounded-full flex-row items-center gap-1"
                >
                  <Ionicons name="open-outline" size={13} color="#FFFFFF" />
                  <Text className="text-[11px] font-bold text-white">Open in Browser</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View className="bg-white/10 border border-white/15 rounded-2xl p-6 items-center max-w-xs w-full">
                <Ionicons name="document-text-outline" size={48} color="#FB7185" />
                <Text className="text-base font-bold text-white mt-3 text-center" numberOfLines={2}>
                  {title}
                </Text>
                <TouchableOpacity
                  onPress={() => WebBrowser.openBrowserAsync(effectiveDownloadUri || uri)}
                  className="mt-4 w-full bg-[#159A1D] py-3 rounded-xl items-center"
                >
                  <Text className="text-sm font-bold text-white">Open PDF</Text>
                </TouchableOpacity>
              </View>
            )
          ) : (
            <Image
              source={{ uri }}
              style={{ width: '100%', height: '100%' }}
              resizeMode="contain"
            />
          )}
        </View>

        {/* Bottom Download Bar */}
        <View
          className="px-4 pt-3 border-t border-white/10 flex-row gap-3"
          style={{ paddingBottom: Math.max(insets.bottom, 16) + 4 }}
        >
          <TouchableOpacity
            onPress={handleDownload}
            className="flex-1 bg-[#159A1D] py-3.5 rounded-xl flex-row items-center justify-center gap-2"
          >
            <Ionicons name="download-outline" size={18} color="#FFFFFF" />
            <Text className="text-sm font-bold text-white">
              {isPdf ? 'Download PDF' : 'Download Image'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}
