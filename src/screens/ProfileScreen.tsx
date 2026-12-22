import React, { useState, useCallback, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, Switch, Alert, RefreshControl } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useGuestStay } from '../context/GuestStayContext';
import { fontFamilies } from '../theme/typography';
import { ui, uiStyles } from '../theme/ui';
import { IdUploadSheet } from '../components/IdUploadSheet';

interface ProfileScreenProps {
  onOpenInvoiceModal?: () => void;
  onOpenPreferences?: () => void;
  onOpenHotelInfo?: () => void;
  onOpenFeedback?: (mode: 'feedback' | 'issue') => void;
}

const getInitials = (name: string) => {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
};

const shortDate = (value?: string) =>
  value ? new Date(value).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' }) : '—';

export const ProfileScreen: React.FC<ProfileScreenProps> = ({ onOpenHotelInfo, onOpenFeedback }) => {
  const {
    reservation,
    logout,
    requestService,
    refreshStayData,
    stayHistory,
    hasActiveRoom,
    fetchStayHistory,
    isBiometricsSupported,
    isBiometricsEnabled,
    biometricTypeLabel,
    savedBiometricEmail,
    enableBiometrics,
    disableBiometrics,
    account,
  } = useGuestStay();
  const [idSheetOpen, setIdSheetOpen] = useState(false);

  const [refreshing, setRefreshing] = useState(false);
  const [isBioSwitching, setIsBioSwitching] = useState(false);
  const [checkoutSending, setCheckoutSending] = useState(false);
  const [showAllStays, setShowAllStays] = useState(false);

  useEffect(() => {
    fetchStayHistory().catch(() => {});
  }, [fetchStayHistory]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await Promise.all([refreshStayData(), fetchStayHistory()]);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    } finally {
      setRefreshing(false);
    }
  }, [refreshStayData, fetchStayHistory]);

  const handleToggleBiometrics = async (val: boolean) => {
    setIsBioSwitching(true);
    try {
      if (val) {
        await enableBiometrics();
      } else {
        await disableBiometrics();
      }
    } finally {
      setIsBioSwitching(false);
    }
  };

  // There is no self-service checkout endpoint, so this asks the front desk to check the guest out.
  // The guest stays signed in so they can keep using their key until the desk completes it.
  const handleCheckout = () => {
    Alert.alert(
      'Request Check-Out',
      `We'll ask the front desk to check you out of ${reservation.suiteNumber || 'your room'} and email your final bill. Your key keeps working until they complete it.`,
      [
        { text: 'Not Now', style: 'cancel' },
        {
          text: 'Request Check-Out',
          onPress: async () => {
            setCheckoutSending(true);
            await requestService(
              'other',
              'Express Check-Out Request',
              `Guest requested check-out of ${reservation.suiteNumber || 'room'} via the app`,
              'The front desk will finalise your bill and confirm your check-out.'
            );
            setCheckoutSending(false);
          },
        },
      ]
    );
  };

  const handleSignOut = () => {
    Alert.alert(
      'Sign Out',
      hasActiveRoom
        ? 'You will need to sign in again to use your digital key. This does not check you out.'
        : 'You can sign back in at any time.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Sign Out', style: 'destructive', onPress: () => logout() },
      ]
    );
  };

  const guestName = reservation.guestName?.trim() || 'Guest';
  const roomLabel = reservation.suiteNumber.replace(/^Suite\s*/i, '');
  const headerSub = savedBiometricEmail || (hasActiveRoom ? `Room ${roomLabel || '—'}` : 'Not checked in');
  const stays = showAllStays ? stayHistory : stayHistory.slice(0, 3);

  return (
    <ScrollView
      style={uiStyles.screen}
      contentContainerStyle={uiStyles.scroll}
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={ui.navy} colors={[ui.navy]} />}
    >
      {/* Profile header */}
      <View style={styles.header}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{getInitials(guestName)}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.name} numberOfLines={1}>
            {guestName}
          </Text>
          <Text style={uiStyles.pageSub} numberOfLines={1}>
            {headerSub}
          </Text>
        </View>
      </View>

      {/* Your stay */}
      {hasActiveRoom && (
        <>
          <Text style={uiStyles.sectionTitle}>Your stay</Text>
          <View style={[uiStyles.card, styles.factsCard]}>
            <Fact label="Room" value={roomLabel || '—'} />
            <Fact label="Check-in" value={reservation.checkInDate || '—'} />
            <Fact
              label="Check-out"
              value={reservation.checkOutDate || '—'}
              sub={reservation.checkOutTime || undefined}
            />
          </View>
        </>
      )}

      {/* Identity (onboarding) */}
      <Text style={uiStyles.sectionTitle}>Identity</Text>
      <View style={uiStyles.card}>
        <ListRow
          icon={account?.idOnFile ? 'id-card-outline' : 'alert-circle-outline'}
          title={account?.idOnFile ? 'ID on file' : 'Add your ID'}
          sub={
            account?.idOnFile
              ? [account.state, account.nationality].filter(Boolean).join(' · ') || 'Tap to replace'
              : 'Needed before you can book a room'
          }
          onPress={() => setIdSheetOpen(true)}
        />
      </View>
      <IdUploadSheet visible={idSheetOpen} onClose={() => setIdSheetOpen(false)} />

      {/* Settings */}
      {isBiometricsSupported && (
        <>
          <Text style={uiStyles.sectionTitle}>Settings</Text>
          <View style={uiStyles.card}>
            <View style={uiStyles.rowItem}>
              <View style={uiStyles.iconBubble}>
                <Ionicons name="finger-print-outline" size={18} color={ui.navy} />
              </View>
              <View style={{ flex: 1, paddingVertical: 12 }}>
                <Text style={uiStyles.rowTitle}>Sign in with {biometricTypeLabel}</Text>
              </View>
              <Switch
                value={isBiometricsEnabled}
                onValueChange={handleToggleBiometrics}
                disabled={isBioSwitching}
                trackColor={{ false: ui.line, true: ui.navy }}
                thumbColor="#FFFFFF"
                accessibilityLabel={`Sign in with ${biometricTypeLabel}`}
              />
            </View>
          </View>
        </>
      )}

      {/* Past stays */}
      {stayHistory.length > 0 && (
        <>
          <View style={styles.sectionHead}>
            <Text style={[uiStyles.sectionTitle, { marginTop: 0, marginBottom: 0 }]}>Past stays</Text>
            {stayHistory.length > 3 && (
              <TouchableOpacity
                onPress={() => setShowAllStays((v) => !v)}
                hitSlop={12}
                accessibilityRole="button"
              >
                <Text style={styles.link}>{showAllStays ? 'Show less' : 'Show all'}</Text>
              </TouchableOpacity>
            )}
          </View>
          <View style={uiStyles.card}>
            {stays.map((item, i) => {
              const nights = item.nights || 1;
              return (
                <React.Fragment key={item.id || i}>
                  {i > 0 && <View style={uiStyles.rowDivider} />}
                  <View style={uiStyles.rowItem}>
                    <View style={uiStyles.iconBubble}>
                      <Ionicons name="bed-outline" size={18} color={ui.navy} />
                    </View>
                    <View style={{ flex: 1, paddingVertical: 12 }}>
                      <Text style={uiStyles.rowTitle} numberOfLines={1}>
                        Room {String(item.suiteNumber).replace(/^Suite\s*/i, '')}
                      </Text>
                      <Text style={uiStyles.rowSub} numberOfLines={1}>
                        {shortDate(item.checkInDate)} – {shortDate(item.checkOutDate)} · {nights}{' '}
                        {nights === 1 ? 'night' : 'nights'}
                      </Text>
                    </View>
                  </View>
                </React.Fragment>
              );
            })}
          </View>
        </>
      )}

      {/* Help */}
      {(onOpenHotelInfo || onOpenFeedback) && (
        <>
          <Text style={uiStyles.sectionTitle}>Help</Text>
          <View style={uiStyles.card}>
            {onOpenHotelInfo && <ListRow icon="business-outline" title="Hotel info & FAQs" onPress={onOpenHotelInfo} />}
            {onOpenFeedback && (
              <>
                {onOpenHotelInfo && <View style={uiStyles.rowDivider} />}
                <ListRow icon="construct-outline" title="Report a problem" onPress={() => onOpenFeedback('issue')} />
                <View style={uiStyles.rowDivider} />
                <ListRow icon="chatbubble-outline" title="Leave feedback" onPress={() => onOpenFeedback('feedback')} />
              </>
            )}
          </View>
        </>
      )}

      {/* Actions */}
      <View style={styles.actions}>
        {hasActiveRoom && (
          <TouchableOpacity
            style={[uiStyles.primaryBtn, checkoutSending && { opacity: 0.6 }]}
            onPress={handleCheckout}
            disabled={checkoutSending}
            activeOpacity={0.88}
            accessibilityRole="button"
            accessibilityState={{ disabled: checkoutSending, busy: checkoutSending }}
          >
            <Text style={uiStyles.primaryBtnText}>{checkoutSending ? 'Sending request…' : 'Request check-out'}</Text>
          </TouchableOpacity>
        )}
        <TouchableOpacity style={styles.signOut} onPress={handleSignOut} activeOpacity={0.7} accessibilityRole="button">
          <Text style={styles.signOutText}>Sign out</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
};

const Fact: React.FC<{ label: string; value: string; sub?: string }> = ({ label, value, sub }) => (
  <View style={styles.fact}>
    <Text style={uiStyles.rowSub}>{label}</Text>
    <Text style={styles.factValue} numberOfLines={1}>
      {value}
    </Text>
    {!!sub && <Text style={uiStyles.rowSub}>{sub}</Text>}
  </View>
);

const ListRow: React.FC<{
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  sub?: string;
  onPress: () => void;
}> = ({ icon, title, sub, onPress }) => (
  <TouchableOpacity style={uiStyles.rowItem} onPress={onPress} activeOpacity={0.7} accessibilityRole="button">
    <View style={uiStyles.iconBubble}>
      <Ionicons name={icon} size={18} color={ui.navy} />
    </View>
    <View style={{ flex: 1, paddingVertical: 12 }}>
      <Text style={uiStyles.rowTitle} numberOfLines={1}>
        {title}
      </Text>
      {!!sub && (
        <Text style={uiStyles.rowSub} numberOfLines={1}>
          {sub}
        </Text>
      )}
    </View>
    <Ionicons name="chevron-forward" size={18} color={ui.faint} />
  </TouchableOpacity>
);

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginTop: 8,
  },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: ui.navy,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontFamily: fontFamilies.bold,
    fontSize: 20,
    color: ui.gold,
  },
  name: {
    fontFamily: fontFamilies.bold,
    fontSize: 22,
    color: ui.ink,
    letterSpacing: -0.3,
  },
  factsCard: {
    flexDirection: 'row',
    paddingVertical: 16,
    paddingHorizontal: 8,
  },
  fact: {
    flex: 1,
    paddingHorizontal: 8,
  },
  factValue: {
    fontFamily: fontFamilies.semiBold,
    fontSize: 15,
    color: ui.ink,
    marginTop: 2,
  },
  sectionHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 28,
    marginBottom: 12,
  },
  link: {
    fontFamily: fontFamilies.semiBold,
    fontSize: 14,
    color: ui.navy,
  },
  actions: {
    marginTop: 32,
    gap: 8,
  },
  signOut: {
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  signOutText: {
    fontFamily: fontFamilies.semiBold,
    fontSize: 15,
    color: ui.red,
  },
});
