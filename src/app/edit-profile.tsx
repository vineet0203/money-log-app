import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Alert,
  Image,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import Header from '../components/common/Header';
import { useUser, useUpdateUser } from '../api/users';
import { resolveMediaUrl, prepareImageFormDataFile, validatePickedImageAsset } from '../utils/media';
import { inputBaseStyle } from '../constants/inputStyles';

export default function EditProfileScreen() {
  const router = useRouter();
  const { data: user, isLoading: isUserLoading } = useUser();
  const updateUser = useUpdateUser();

  const [name, setName] = useState('');
  const [profileImageAsset, setProfileImageAsset] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const profileImageUri = profileImageAsset?.uri ?? null;

  useEffect(() => {
    if (user) {
      setName(user.name || '');
    }
  }, [user]);

  const handlePickImage = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert(
        'Permission needed',
        'Please allow camera roll access to upload a profile picture.'
      );
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
      preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
    });

    if (!result.canceled && result.assets && result.assets.length > 0) {
      const validationError = validatePickedImageAsset(result.assets[0]);
      if (validationError) {
        Alert.alert('Invalid Image', validationError);
        return;
      }
      setProfileImageAsset(result.assets[0]);
    }
  };

  const handleSave = async () => {
    if (!name.trim()) {
      Alert.alert('Required', 'Name cannot be empty.');
      return;
    }

    try {
      if (profileImageAsset) {
        const formData = new FormData() as any;
        formData.append('name', name.trim());
        formData.append('profile_image', prepareImageFormDataFile(profileImageAsset, 'profile'));

        await updateUser.mutateAsync(formData);
      } else {
        await updateUser.mutateAsync({ name: name.trim() });
      }

      router.back();
    } catch (error: any) {
      Alert.alert(
        'Error',
        error.response?.data?.error || 'Failed to update profile.'
      );
    }
  };

  if (isUserLoading) {
    return (
      <View className="flex-1 bg-white items-center justify-center">
        <ActivityIndicator size="large" color="#159A1D" />
      </View>
    );
  }

  return (
    <View className="flex-1 bg-white">
      <Header title="Edit Profile" showBack={true} />

      <ScrollView
        contentContainerStyle={{ padding: 20, paddingBottom: 100 }}
        showsVerticalScrollIndicator={false}
      >
        {/* Profile Image Picker */}
        <View className="items-center mb-8 mt-4">
          <TouchableOpacity
            onPress={handlePickImage}
            activeOpacity={0.8}
            className="relative"
          >
            <View className="w-28 h-28 rounded-full bg-slate-100 items-center justify-center overflow-hidden border-4 border-slate-50">
              {profileImageUri ? (
                <Image
                  source={{ uri: profileImageUri }}
                  className="w-full h-full"
                  resizeMode="cover"
                />
              ) : resolveMediaUrl(user?.profile_image_url) ? (
                <Image
                  source={{ uri: resolveMediaUrl(user?.profile_image_url)! }}
                  className="w-full h-full"
                  resizeMode="cover"
                />
              ) : (
                <Ionicons name="person" size={48} color="#94A3B8" />
              )}
            </View>
            <View className="absolute bottom-0 right-0 bg-[#159A1D] w-8 h-8 rounded-full items-center justify-center border-2 border-white">
              <Ionicons name="camera" size={14} color="#FFF" />
            </View>
          </TouchableOpacity>
        </View>

        {/* Full Name */}
        <Text className="text-gray-700 mb-2 font-bold ml-1 text-xs uppercase tracking-wider">
          Full Name
        </Text>
        <TextInput
          className="bg-gray-50 border border-gray-200 rounded-2xl p-4 mb-5 text-gray-800 text-base font-semibold"
          placeholder="John Doe"
          value={name}
          onChangeText={setName}
          style={inputBaseStyle}
        />

        {/* Email Address (Locked Primary ID) */}
        <View className="flex-row items-center justify-between mb-2 ml-1">
          <Text className="text-gray-700 font-bold text-xs uppercase tracking-wider">
            Email Address
          </Text>
          <View className="flex-row items-center bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
            <Ionicons name="shield-checkmark" size={11} color="#159A1D" />
            <Text className="text-[10px] font-bold text-[#159A1D] ml-1">
              Primary ID
            </Text>
          </View>
        </View>
        <View className="bg-slate-100/70 border border-slate-200 rounded-2xl p-4 mb-2 flex-row items-center justify-between">
          <Text className="text-slate-600 text-base font-semibold flex-1 mr-2" numberOfLines={1}>
            {user?.email || 'No email registered'}
          </Text>
          <Ionicons name="lock-closed" size={16} color="#94A3B8" />
        </View>
        <Text className="text-slate-400 text-[11px] mb-5 ml-1">
          Your email address is your verified primary login ID and cannot be changed.
        </Text>

        <TouchableOpacity
          className="bg-[#159A1D] py-4 rounded-full items-center shadow-md shadow-emerald-600/30 mt-4"
          onPress={handleSave}
          disabled={updateUser.isPending}
        >
          {updateUser.isPending ? (
            <ActivityIndicator color="white" />
          ) : (
            <Text className="text-white font-extrabold text-lg tracking-wide">
              Save Changes
            </Text>
          )}
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}
