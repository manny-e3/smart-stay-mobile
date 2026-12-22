import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Image, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { IdDocumentType } from '../services/guestApi';
import { fontFamilies } from '../theme/typography';
import { ui } from '../theme/ui';

export const ID_TYPES: { id: IdDocumentType; label: string }[] = [
  { id: 'national_id', label: 'National ID' },
  { id: 'passport', label: 'Passport' },
  { id: 'drivers_license', label: 'Driver’s licence' },
  { id: 'voters_card', label: 'Voter’s card' },
  { id: 'other', label: 'Other' },
];

interface Props {
  idType: IdDocumentType;
  onChangeType: (t: IdDocumentType) => void;
  imageUri: string | null;
  onChangeImage: (uri: string | null) => void;
}

/** Choose the ID type, then take a photo of it or pick one from the gallery. */
export const IdDocumentPicker: React.FC<Props> = ({ idType, onChangeType, imageUri, onChangeImage }) => {
  const pick = async (source: 'camera' | 'library') => {
    try {
      if (source === 'camera') {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) {
          Alert.alert('Camera access needed', 'Allow camera access in Settings, or upload a photo of your ID instead.');
          return;
        }
      }
      const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.7, allowsEditing: true };
      const result = source === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
      if (!result.canceled && result.assets?.[0]?.uri) onChangeImage(result.assets[0].uri);
    } catch {
      Alert.alert('Couldn’t open', source === 'camera' ? 'The camera isn’t available on this device.' : 'Your photos couldn’t be opened.');
    }
  };

  return (
    <View>
      <Text style={styles.label}>ID type</Text>
      <View style={styles.chips}>
        {ID_TYPES.map((t) => {
          const active = t.id === idType;
          return (
            <TouchableOpacity
              key={t.id}
              style={[styles.chip, active && styles.chipActive]}
              onPress={() => onChangeType(t.id)}
              accessibilityRole="radio"
              accessibilityState={{ selected: active }}
            >
              <Text style={[styles.chipText, active && styles.chipTextActive]}>{t.label}</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <Text style={[styles.label, { marginTop: 16 }]}>Photo of your ID</Text>
      {imageUri ? (
        <View style={styles.previewWrap}>
          <Image source={{ uri: imageUri }} style={styles.preview} resizeMode="cover" accessibilityLabel="Your ID photo" />
          <View style={styles.previewBar}>
            <View style={styles.okRow}>
              <Ionicons name="checkmark-circle" size={18} color={ui.green} />
              <Text style={styles.okText}>ID photo added</Text>
            </View>
            <TouchableOpacity onPress={() => onChangeImage(null)} hitSlop={10} accessibilityRole="button">
              <Text style={styles.retake}>Change</Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : (
        <View style={styles.buttons}>
          <TouchableOpacity style={styles.bigBtn} onPress={() => pick('camera')} accessibilityRole="button">
            <Ionicons name="camera-outline" size={24} color={ui.navy} />
            <Text style={styles.bigBtnText}>Take photo</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.bigBtn} onPress={() => pick('library')} accessibilityRole="button">
            <Ionicons name="image-outline" size={24} color={ui.navy} />
            <Text style={styles.bigBtnText}>Upload</Text>
          </TouchableOpacity>
        </View>
      )}
      <Text style={styles.hint}>Make sure your name and photo are clear. Only hotel staff can see it.</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  label: {
    fontFamily: fontFamilies.semiBold,
    fontSize: 13,
    color: '#334155',
    marginBottom: 8,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: ui.line,
    backgroundColor: '#F8FAFC',
  },
  chipActive: {
    backgroundColor: ui.navy,
    borderColor: ui.navy,
  },
  chipText: {
    fontFamily: fontFamilies.semiBold,
    fontSize: 13,
    color: ui.text,
  },
  chipTextActive: {
    color: ui.gold,
  },
  buttons: {
    flexDirection: 'row',
    gap: 10,
  },
  bigBtn: {
    flex: 1,
    height: 92,
    borderRadius: 16,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  bigBtnText: {
    fontFamily: fontFamilies.semiBold,
    fontSize: 14,
    color: ui.navy,
  },
  previewWrap: {
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: ui.line,
  },
  preview: {
    width: '100%',
    height: 170,
    backgroundColor: '#E2E8F0',
  },
  previewBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: '#FFFFFF',
  },
  okRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  okText: {
    fontFamily: fontFamilies.semiBold,
    fontSize: 14,
    color: ui.ink,
  },
  retake: {
    fontFamily: fontFamilies.bold,
    fontSize: 14,
    color: ui.navy,
  },
  hint: {
    fontFamily: fontFamilies.regular,
    fontSize: 12,
    color: ui.muted,
    marginTop: 8,
  },
});
