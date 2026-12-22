import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Image } from 'react-native';
import { useGuestStay } from '../context/GuestStayContext';
import { fontFamilies } from '../theme/typography';
import { ui } from '../theme/ui';
import { BrandLogo } from './BrandLogo';
import { DEFAULT_API_BASE } from '../services/guestApi';

interface SmartStayHeaderProps {
  onOpenProfile?: () => void;
}

export const SmartStayHeader: React.FC<SmartStayHeaderProps> = ({ onOpenProfile }) => {
  const { reservation, hotelInfo } = useGuestStay();
  const logoUri = hotelInfo?.logoUrl
    ? (hotelInfo.logoUrl.startsWith('http') ? hotelInfo.logoUrl : `${DEFAULT_API_BASE}${hotelInfo.logoUrl}`)
    : null;
  const primaryColor = hotelInfo?.primaryColor || ui.navy;

  const initials = (() => {
    const name = reservation.guestName?.trim();
    if (!name) return 'G';
    const parts = name.split(/\s+/);
    return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
  })();

  return (
    <View style={styles.container}>
      <View style={styles.brand}>
        {logoUri ? (
          <Image source={{ uri: logoUri }} style={styles.customLogo} resizeMode="contain" />
        ) : (
          <BrandLogo height={30} />
        )}
      </View>

      <TouchableOpacity
        style={[styles.avatar, { backgroundColor: primaryColor }]}
        onPress={onOpenProfile}
        activeOpacity={0.8}
        accessibilityRole="button"
        accessibilityLabel="Open profile"
        hitSlop={6}
      >
        <Text style={styles.initials}>{initials}</Text>
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: ui.gutter,
    paddingVertical: 10,
    backgroundColor: ui.canvas,
  },
  brand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  customLogo: {
    height: 30,
    width: 140,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: ui.navy,
    alignItems: 'center',
    justifyContent: 'center',
  },
  initials: {
    fontFamily: fontFamilies.bold,
    fontSize: 14,
    color: ui.gold,
  },
});
