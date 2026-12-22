import React, { useState } from 'react';
import { Modal, View, Text, StyleSheet, TouchableOpacity, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useGuestStay } from '../context/GuestStayContext';
import { fontFamilies } from '../theme/typography';

/**
 * Shown once after a password sign-in when the device supports biometrics
 * and it isn't turned on yet.
 */
export const BiometricOfferModal: React.FC = () => {
  const { biometricOffer, dismissBiometricOffer, enableBiometrics, biometricTypeLabel } = useGuestStay();
  const insets = useSafeAreaInsets();
  const [busy, setBusy] = useState(false);
  const isFace = biometricTypeLabel.toLowerCase().includes('face');

  const handleEnable = async () => {
    if (!biometricOffer) return;
    setBusy(true);
    try {
      await enableBiometrics(biometricOffer.email, biometricOffer.password);
    } finally {
      setBusy(false);
      dismissBiometricOffer();
    }
  };

  return (
    <Modal visible={!!biometricOffer} transparent animationType="slide" onRequestClose={dismissBiometricOffer}>
      <View style={styles.overlay}>
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
          <View style={styles.iconWrap}>
            <Ionicons name={isFace ? 'scan-outline' : 'finger-print'} size={34} color="#0B1F3A" />
          </View>
          <Text style={styles.title}>Sign in faster next time?</Text>
          <Text style={styles.body}>Use {biometricTypeLabel.toLowerCase()} instead of typing your password.</Text>

          <TouchableOpacity style={styles.primary} onPress={handleEnable} disabled={busy} accessibilityRole="button">
            {busy ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.primaryText}>Turn on {biometricTypeLabel}</Text>}
          </TouchableOpacity>
          <TouchableOpacity style={styles.secondary} onPress={dismissBiometricOffer} accessibilityRole="button">
            <Text style={styles.secondaryText}>Not now</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(11,31,58,0.45)',
  },
  sheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 24,
    paddingTop: 28,
    alignItems: 'center',
  },
  iconWrap: {
    width: 68,
    height: 68,
    borderRadius: 22,
    backgroundColor: '#FEF6D8',
    borderWidth: 1.5,
    borderColor: '#FED255',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  title: {
    fontFamily: fontFamilies.bold,
    fontSize: 20,
    color: '#0F172A',
    textAlign: 'center',
  },
  body: {
    fontFamily: fontFamilies.regular,
    fontSize: 14,
    color: '#64748B',
    textAlign: 'center',
    marginTop: 6,
    marginBottom: 22,
  },
  primary: {
    alignSelf: 'stretch',
    height: 54,
    borderRadius: 14,
    backgroundColor: '#0B1F3A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryText: {
    fontFamily: fontFamilies.bold,
    fontSize: 16,
    color: '#FFFFFF',
  },
  secondary: {
    alignSelf: 'stretch',
    height: 50,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
  },
  secondaryText: {
    fontFamily: fontFamilies.semiBold,
    fontSize: 15,
    color: '#64748B',
  },
});
