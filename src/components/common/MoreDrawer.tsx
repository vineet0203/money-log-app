import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  ScrollView,
  Animated,
  Dimensions,
  Pressable,
  Image,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as WebBrowser from 'expo-web-browser';
import { useAuthStore } from '../../store/authStore';
import { useUser } from '../../api/users';
import { resolveMediaUrl } from '../../utils/media';

interface MoreDrawerProps {
  visible: boolean;
  onClose: () => void;
}

interface DrawerMenuItem {
  title: string;
  icon: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
}

interface DrawerSection {
  id: string;
  title: string;
  items: DrawerMenuItem[];
}

const DRAWER_WIDTH = Math.min(Dimensions.get('window').width * 0.84, 340);

export default function MoreDrawer({ visible, onClose }: MoreDrawerProps) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { logout } = useAuthStore();
  const { data: user } = useUser();

  const slideAnim = useRef(new Animated.Value(DRAWER_WIDTH)).current;
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const [rendered, setRendered] = useState(visible);
  const [isLogoutModalVisible, setLogoutModalVisible] = useState(false);
  const [collapsedSections, setCollapsedSections] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (visible) {
      setRendered(true);
      Animated.parallel([
        Animated.timing(slideAnim, {
          toValue: 0,
          duration: 240,
          useNativeDriver: true,
        }),
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 220,
          useNativeDriver: true,
        }),
      ]).start();
    } else {
      Animated.parallel([
        Animated.timing(slideAnim, {
          toValue: DRAWER_WIDTH,
          duration: 200,
          useNativeDriver: true,
        }),
        Animated.timing(fadeAnim, {
          toValue: 0,
          duration: 180,
          useNativeDriver: true,
        }),
      ]).start(({ finished }) => {
        if (finished) setRendered(false);
      });
    }
  }, [visible, slideAnim, fadeAnim]);

  const navigateAndClose = (path: string) => {
    onClose();
    setTimeout(() => {
      router.push(path as any);
    }, 150);
  };

  const toggleSection = (id: string) => {
    setCollapsedSections((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const sections: DrawerSection[] = [
    {
      id: 'finance',
      title: 'Finance & Bills',
      items: [
        {
          title: 'AI Receipt Manager',
          icon: 'scan-outline',
          onPress: () => navigateAndClose('/receipts'),
        },
        {
          title: 'Categories & Budgets',
          icon: 'layers-outline',
          onPress: () => navigateAndClose('/categories'),
        },
        {
          title: 'Renewal Reminders',
          icon: 'calendar-outline',
          onPress: () => navigateAndClose('/renewal-reminders'),
        },
        {
          title: 'Billers & Vendors',
          icon: 'business-outline',
          onPress: () => navigateAndClose('/billers'),
        },
      ],
    },
    {
      id: 'pos',
      title: 'Point of Sale',
      items: [
        {
          title: 'Sales History',
          icon: 'time-outline',
          onPress: () => navigateAndClose('/sales-history'),
        },
        {
          title: 'Returns & Exchanges',
          icon: 'return-up-back-outline',
          onPress: () => navigateAndClose('/returns'),
        },
      ],
    },
    {
      id: 'account',
      title: 'Reports & Settings',
      items: [
        {
          title: 'Reports & Analytics',
          icon: 'pie-chart-outline',
          onPress: () => navigateAndClose('/reports'),
        },
        {
          title: 'Notification Settings',
          icon: 'notifications-outline',
          onPress: () => navigateAndClose('/notification-settings'),
        },
        {
          title: 'Privacy Policy',
          icon: 'shield-checkmark-outline',
          onPress: () => {
            onClose();
            WebBrowser.openBrowserAsync('https://moneylog.com/privacy-policy');
          },
        },
      ],
    },
  ];

  const profileImageUrl = resolveMediaUrl(user?.profile_image_url) ?? undefined;
  const initials = (user?.name || 'U')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <>
      <Modal
        visible={rendered}
        transparent
        animationType="none"
        onRequestClose={onClose}
        statusBarTranslucent
      >
        <View className="flex-1 flex-row justify-end">
          {/* Dimmed Backdrop */}
          <Animated.View
            style={{ opacity: fadeAnim }}
            className="absolute inset-0 bg-slate-900/45"
          >
            <Pressable className="flex-1" onPress={onClose} />
          </Animated.View>

          {/* Slide-in Drawer Panel */}
          <Animated.View
            style={{
              width: DRAWER_WIDTH,
              transform: [{ translateX: slideAnim }],
              paddingTop: insets.top + 8,
              paddingBottom: Math.max(insets.bottom, 16),
            }}
            className="bg-white h-full shadow-2xl border-l border-slate-100"
          >
            {/* Top Drawer Header */}
            <View className="px-4 pb-3 border-b border-slate-100 flex-row items-center justify-between">
              <TouchableOpacity
                activeOpacity={0.75}
                onPress={() => navigateAndClose('/profile')}
                className="flex-row items-center flex-1 mr-2"
              >
                {profileImageUrl ? (
                  <Image
                    source={{ uri: profileImageUrl }}
                    className="w-11 h-11 rounded-full bg-emerald-100 mr-3"
                  />
                ) : (
                  <View className="w-11 h-11 rounded-full bg-[#159A1D] items-center justify-center mr-3">
                    <Text className="text-white font-extrabold text-sm">{initials}</Text>
                  </View>
                )}
                <View className="flex-1">
                  <Text className="text-sm font-extrabold text-slate-900" numberOfLines={1}>
                    {user?.name || 'User'}
                  </Text>
                  <Text className="text-xs text-slate-500" numberOfLines={1}>
                    {user?.email || 'No email'}
                  </Text>
                </View>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={onClose}
                className="w-9 h-9 rounded-full bg-slate-100 items-center justify-center"
                activeOpacity={0.7}
              >
                <Ionicons name="close" size={20} color="#0F172A" />
              </TouchableOpacity>
            </View>

            {/* Categorized Sections */}
            <ScrollView
              className="flex-1 px-3 py-3"
              showsVerticalScrollIndicator={false}
            >
              {sections.map((section) => {
                const isCollapsed = Boolean(collapsedSections[section.id]);
                return (
                  <View key={section.id} className="mb-3">
                    <TouchableOpacity
                      onPress={() => toggleSection(section.id)}
                      activeOpacity={0.7}
                      className="flex-row items-center justify-between px-2 py-1.5"
                    >
                      <Text className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                        {section.title}
                      </Text>
                      <Ionicons
                        name={isCollapsed ? 'chevron-down' : 'chevron-up'}
                        size={14}
                        color="#94A3B8"
                      />
                    </TouchableOpacity>

                    {!isCollapsed && (
                      <View className="bg-slate-50/80 rounded-2xl border border-slate-100 overflow-hidden mt-1">
                        {section.items.map((item, idx) => (
                          <TouchableOpacity
                            key={item.title}
                            onPress={item.onPress}
                            activeOpacity={0.7}
                            className={`flex-row items-center justify-between px-3.5 py-3 bg-white ${
                              idx < section.items.length - 1 ? 'border-b border-slate-100' : ''
                            }`}
                          >
                            <View className="flex-row items-center">
                              <View className="w-8 h-8 rounded-xl bg-slate-50 items-center justify-center mr-3">
                                <Ionicons name={item.icon} size={18} color="#159A1D" />
                              </View>
                              <Text className="text-sm font-semibold text-slate-800">
                                {item.title}
                              </Text>
                            </View>
                            <Ionicons name="chevron-forward" size={16} color="#CBD5E1" />
                          </TouchableOpacity>
                        ))}
                      </View>
                    )}
                  </View>
                );
              })}
            </ScrollView>

            {/* Logout Footer */}
            <View className="px-3 pt-2.5 pb-1 border-t border-slate-100">
              <TouchableOpacity
                onPress={() => {
                  onClose();
                  setTimeout(() => setLogoutModalVisible(true), 220);
                }}
                activeOpacity={0.8}
                className="flex-row items-center justify-between px-3.5 py-3 rounded-2xl bg-rose-50 border border-rose-100"
              >
                <View className="flex-row items-center">
                  <View className="w-8 h-8 rounded-xl bg-rose-100/80 items-center justify-center mr-3">
                    <Ionicons name="log-out-outline" size={18} color="#E11D48" />
                  </View>
                  <Text className="text-sm font-bold text-rose-600">Log Out</Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color="#FDA4AF" />
              </TouchableOpacity>
            </View>
          </Animated.View>
        </View>
      </Modal>

      {/* Logout Confirmation Modal */}
      <Modal
        visible={isLogoutModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setLogoutModalVisible(false)}
      >
        <View
          style={{
            flex: 1,
            backgroundColor: 'rgba(15, 23, 42, 0.45)',
            alignItems: 'center',
            justifyContent: 'center',
            paddingHorizontal: 24,
          }}
        >
          <View className="bg-white rounded-3xl p-6 w-full max-w-sm shadow-2xl border border-slate-100">
            <View className="w-14 h-14 rounded-2xl bg-rose-50 items-center justify-center mx-auto mb-4 border border-rose-100">
              <Ionicons name="log-out-outline" size={28} color="#E11D48" />
            </View>

            <Text className="text-lg font-black text-slate-900 text-center mb-1.5">
              Log Out?
            </Text>
            <Text className="text-xs text-slate-500 font-medium text-center mb-6 leading-relaxed">
              Are you sure you want to sign out of your account? You will need to sign in again to access your finances.
            </Text>

            <View className="flex-row gap-3">
              <TouchableOpacity
                onPress={() => setLogoutModalVisible(false)}
                className="flex-1 py-3.5 rounded-xl bg-slate-100 items-center justify-center"
                activeOpacity={0.7}
              >
                <Text className="text-sm font-bold text-slate-700">Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => {
                  setLogoutModalVisible(false);
                  logout();
                }}
                className="flex-1 py-3.5 rounded-xl bg-rose-600 items-center justify-center"
                activeOpacity={0.85}
              >
                <Text className="text-sm font-bold text-white">Log Out</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </>
  );
}
