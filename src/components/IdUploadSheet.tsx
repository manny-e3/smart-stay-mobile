import React, { useState } from 'react';
import { Modal, View, Text, StyleSheet, TouchableOpacity, ActivityIndicator, ScrollView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useGuestStay } from '../context/GuestStayContext';
import { IdDocumentType } from '../services/guestApi';
import { IdDocumentPicker } from './IdDocumentPicker';
import { fontFamilies } from '../theme/typography';
import { ui, uiStyles } from '../theme/ui';

/** Bottom sheet to add or replace the guest's ID photo. */
export const IdUploadSheet: React.FC<{ visible: boolean; onClose: () => void }> = ({ visible, onClose }) => {
  const { uploadIdDocument, account } = useGuestStay();
  const insets = useSafeAreaInsets();
  const [idType, setIdType] = useState<IdDocumentType>(account?.idDocumentType || 'national_id');
  const [image, setImage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (!image) return;
    setSaving(true);
    try {
      if (await uploadIdDocument({ idType, idImageUri: image })) {
        setImage(null);
        onClose();
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <TouchableOpacity style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close" />
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
          <View style={styles.head}>
            <Text style={styles.title}>{account?.idOnFile ? 'Replace your ID' : 'Add your ID'}</Text>
            <TouchableOpacity onPress={onClose} style={styles.close} accessibilityRole="button" accessibilityLabel="Close">
              <Ionicons name="close" size={20} color={ui.navy} />
            </TouchableOpacity>
          </View>
          <Text style={styles.sub}>Needed once before you can book. Only hotel staff can see it.</Text>
          <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            <IdDocumentPicker idType={idType} onChangeType={setIdType} imageUri={image} onChangeImage={setImage} />
          </ScrollView>
          <TouchableOpacity
            style={[uiStyles.primaryBtn, { marginTop: 16 }, (!image || saving) && { opacity: 0.5 }]}
            onPress={save}
            disabled={!image || saving}
            accessibilityRole="button"
          >
            {saving ? <ActivityIndicator color="#FFFFFF" /> : <Text style={uiStyles.primaryBtnText}>Save ID</Text>}
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(11,31,58,0.45)' },
  sheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 24,
    paddingTop: 20,
    maxHeight: '90%',
  },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontFamily: fontFamilies.bold, fontSize: 20, color: ui.ink },
  sub: { fontFamily: fontFamilies.regular, fontSize: 13, color: ui.muted, marginTop: 4, marginBottom: 16 },
  close: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#F1F4F8',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
