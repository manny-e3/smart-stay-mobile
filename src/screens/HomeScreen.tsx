import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  RefreshControl,
  Linking,
  Modal,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { useGuestStay } from '../context/GuestStayContext';
import { fontFamilies } from '../theme/typography';
import { ui, uiStyles, greetingForNow } from '../theme/ui';
import { SmartStayTab } from '../components/SmartStayBottomNav';
import { QrScannerModal } from '../components/QrScannerModal';
import { ServiceRequest } from '../types';

interface HomeScreenProps {
  onNavigateTab: (tab: SmartStayTab) => void;
  onOpenChat?: () => void;
  onOpenBookStay?: () => void;
  onOpenRequestDetail?: (requestId: string) => void;
  onOpenVoiceAssistant?: () => void;
}

type Tile = {
  key: string;
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: string;
  on: boolean;
  onPress: () => void;
  isSwitch?: boolean;
  offline?: boolean;
};

const requestIcon = (type: ServiceRequest['type']): keyof typeof Ionicons.glyphMap =>
  type === 'dining' ? 'restaurant-outline' : type === 'concierge' ? 'chatbubbles-outline' : type === 'valet' ? 'car-outline' : 'sparkles-outline';

export const HomeScreen: React.FC<HomeScreenProps> = ({
  onNavigateTab,
  onOpenChat,
  onOpenBookStay,
  onOpenRequestDetail,
  onOpenVoiceAssistant,
}) => {
  const {
    reservation,
    doorState,
    keyStatus,
    dndActive,
    toggleDnd,
    unlockDoor,
    lockDoor,
    climate,
    cleaningRequested,
    toggleCleaningRequested,
    light,
    tv,
    fridge,
    toggleAcPower,
    toggleLightPower,
    toggleTvPower,
    toggleFridgePower,
    isDeviceOnline,
    unlockCountdown,
    requests,
    refreshStayData,
    hasActiveRoom,
    linkBooking,
    hotelInfo,
    showToast,
  } = useGuestStay();
  const insets = useSafeAreaInsets();

  const [refreshing, setRefreshing] = useState(false);
  const [codeSheetOpen, setCodeSheetOpen] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [checkInCode, setCheckInCode] = useState('');
  const [checkInLoading, setCheckInLoading] = useState(false);

  const openRequests = requests.filter((r) => r.status === 'pending' || r.status === 'in_progress');
  const firstName = reservation.guestName ? reservation.guestName.split(' ')[0] : 'there';
  const receptionPhone = reservation.conciergePhone || hotelInfo?.receptionPhone || '';
  const isUnlocked = doorState === 'unlocked';
  const isUnlocking = doorState === 'unlocking';

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await refreshStayData();
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    } finally {
      setRefreshing(false);
    }
  }, [refreshStayData]);

  const callReception = () => {
    if (!receptionPhone) return;
    Linking.openURL(`tel:${receptionPhone.replace(/[^0-9+]/g, '')}`).catch(() =>
      showToast('Reception', receptionPhone, 'info')
    );
  };

  const submitCode = async () => {
    if (!checkInCode.trim()) {
      showToast('Almost there', 'Enter the code from your confirmation email or the front desk.', 'alert');
      return;
    }
    setCheckInLoading(true);
    try {
      const res = await linkBooking({ bookingCode: checkInCode.trim(), reference: checkInCode.trim() });
      if (res.success) {
        setCodeSheetOpen(false);
        setCheckInCode('');
      }
    } finally {
      setCheckInLoading(false);
    }
  };

  const handleScan = async (qrData: string) => {
    let token = qrData.trim();
    let bookingCode: string | undefined;
    let reference: string | undefined;
    if (token.startsWith('{') && token.endsWith('}')) {
      try {
        const parsed = JSON.parse(token);
        token = parsed.qrToken || parsed.token || token;
        bookingCode = parsed.accessCode || parsed.code;
        reference = parsed.reference;
      } catch {
        // use raw
      }
    } else {
      const match = token.match(/[?&]token=([^&]+)/);
      if (match?.[1]) token = decodeURIComponent(match[1]);
    }
    const res = await linkBooking({
      qrData,
      qrToken: token,
      bookingCode: bookingCode || (token.length <= 10 ? token : undefined),
      reference,
    });
    if (res.success) setScannerOpen(false);
    return res.success;
  };

  /* ---------------- room tiles (checked-in) ----------------
     Tapping a switch tile turns that device on/off right here; "All controls" opens the full controls tab. */
  // A device whose room controller isn't reporting can't be switched: show it as Offline and disable it
  const acLive = isDeviceOnline('thermostat');
  const lightLive = isDeviceOnline('light');
  const tvLive = isDeviceOnline('tv');
  const fridgeLive = isDeviceOnline('fridge');
  const acOn = acLive && climate.power !== false;
  const switchValue = (live: boolean, on: boolean, onText = 'On') => (!live ? 'Offline' : on ? onText : 'Off');
  const tiles: Tile[] = [
    { key: 'ac', icon: 'snow-outline', label: 'AC', value: switchValue(acLive, acOn, `${climate.targetTemp}°`), on: acOn, onPress: toggleAcPower, isSwitch: true, offline: !acLive },
    { key: 'light', icon: 'bulb-outline', label: 'Lights', value: switchValue(lightLive, light.power), on: lightLive && light.power, onPress: toggleLightPower, isSwitch: true, offline: !lightLive },
    { key: 'tv', icon: 'tv-outline', label: 'TV', value: switchValue(tvLive, tv.power), on: tvLive && tv.power, onPress: toggleTvPower, isSwitch: true, offline: !tvLive },
    { key: 'fridge', icon: 'cube-outline', label: 'Fridge', value: switchValue(fridgeLive, fridge.power), on: fridgeLive && fridge.power, onPress: toggleFridgePower, isSwitch: true, offline: !fridgeLive },
    {
      key: 'voice',
      icon: 'mic-outline',
      label: 'Voice',
      value: 'Speak',
      on: false,
      onPress: () => (onOpenVoiceAssistant ? onOpenVoiceAssistant() : onNavigateTab('controls')),
    },
    { key: 'all', icon: 'options-outline', label: 'Controls', value: 'All', on: false, onPress: () => onNavigateTab('controls') },
  ];
  const tileRows = [tiles.slice(0, 3), tiles.slice(3, 6)];

  return (
    <ScrollView
      style={uiStyles.screen}
      contentContainerStyle={uiStyles.scroll}
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={ui.navy} colors={[ui.navy]} />}
    >
      {/* Greeting */}
      <Text style={uiStyles.pageTitle}>
        {greetingForNow()}, {firstName}
      </Text>
      <Text style={uiStyles.pageSub}>
        {hasActiveRoom
          ? [reservation.suiteType, reservation.checkOutDate && `Check-out ${reservation.checkOutDate}`].filter(Boolean).join(' · ')
          : 'Your room isn’t assigned yet'}
      </Text>

      {hasActiveRoom ? (
        <>
          {/* ---------- Digital key ---------- */}
          <View style={styles.keyCard}>
            <View style={styles.keyTop}>
              <View>
                <Text style={styles.keyLabel}>Your room</Text>
                <Text style={styles.keyRoom}>{reservation.suiteNumber.replace(/^Suite\s*/i, '') || '—'}</Text>
              </View>
              <View style={[styles.keyStatus, keyStatus !== 'connected' && styles.keyStatusOff]}>
                <View style={[styles.keyDot, { backgroundColor: keyStatus === 'connected' ? '#4ADE80' : '#FBBF24' }]} />
                <Text style={styles.keyStatusText}>{keyStatus === 'connected' ? 'Key ready' : 'Key offline'}</Text>
              </View>
            </View>

            <TouchableOpacity
              style={[styles.unlockBtn, isUnlocked && styles.unlockBtnOpen]}
              onPress={isUnlocked ? lockDoor : unlockDoor}
              disabled={isUnlocking}
              activeOpacity={0.88}
              accessibilityRole="button"
              accessibilityLabel={isUnlocked ? 'Lock door' : 'Unlock door'}
            >
              {isUnlocking ? (
                <ActivityIndicator color={ui.navy} />
              ) : (
                <>
                  <Ionicons name={isUnlocked ? 'lock-open' : 'lock-closed'} size={20} color={isUnlocked ? '#FFFFFF' : ui.navy} />
                  <Text style={[styles.unlockText, isUnlocked && { color: '#FFFFFF' }]}>
                    {isUnlocked ? `Unlocked · relocks in ${unlockCountdown}s` : 'Unlock door'}
                  </Text>
                </>
              )}
            </TouchableOpacity>
          </View>

          {/* ---------- Room status toggles ---------- */}
          <View style={styles.toggleRow}>
            <TouchableOpacity
              style={[styles.toggle, dndActive && styles.toggleDnd]}
              onPress={toggleDnd}
              activeOpacity={0.85}
              accessibilityRole="switch"
              accessibilityState={{ checked: dndActive }}
            >
              <Ionicons name="moon" size={18} color={dndActive ? ui.red : ui.muted} />
              <View style={{ flex: 1 }}>
                <Text style={styles.toggleTitle}>Do not disturb</Text>
                <Text style={[styles.toggleState, dndActive && { color: ui.red }]}>{dndActive ? 'On' : 'Off'}</Text>
              </View>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.toggle, cleaningRequested && styles.toggleClean]}
              onPress={() => toggleCleaningRequested()}
              activeOpacity={0.85}
              accessibilityRole="switch"
              accessibilityState={{ checked: cleaningRequested }}
            >
              <Ionicons name="sparkles" size={18} color={cleaningRequested ? ui.green : ui.muted} />
              <View style={{ flex: 1 }}>
                <Text style={styles.toggleTitle}>Clean my room</Text>
                <Text style={[styles.toggleState, cleaningRequested && { color: ui.green }]}>
                  {cleaningRequested ? 'Requested' : 'Off'}
                </Text>
              </View>
            </TouchableOpacity>
          </View>

          {/* ---------- Room at a glance ---------- */}
          <View style={styles.sectionHead}>
            <Text style={[uiStyles.sectionTitle, { marginTop: 0, marginBottom: 0 }]}>Room</Text>
            <TouchableOpacity onPress={() => onNavigateTab('controls')} hitSlop={10} accessibilityRole="button">
              <Text style={styles.link}>All controls</Text>
            </TouchableOpacity>
          </View>
          {tileRows.map((row, ri) => (
            <View key={ri} style={[styles.tileRow, ri > 0 && { marginTop: 10 }]}>
              {row.map((t) => (
                <TouchableOpacity
                  key={t.key}
                  style={[styles.tile, t.on && styles.tileOn, t.offline && styles.tileOffline]}
                  onPress={t.onPress}
                  disabled={t.offline}
                  activeOpacity={0.85}
                  accessibilityRole={t.isSwitch ? 'switch' : 'button'}
                  accessibilityState={t.isSwitch ? { checked: t.on, disabled: Boolean(t.offline) } : undefined}
                  accessibilityLabel={t.offline ? `${t.label}, offline` : t.isSwitch ? t.label : `${t.label}: ${t.value}`}
                >
                  <View style={[styles.tileIcon, t.on && styles.tileIconOn, !t.isSwitch && styles.tileIconAction, t.offline && styles.tileIconOffline]}>
                    <Ionicons name={t.offline ? 'cloud-offline-outline' : t.icon} size={18} color={t.on || !t.isSwitch ? ui.navy : ui.faint} />
                  </View>
                  <Text style={[styles.tileValue, t.isSwitch && !t.on && { color: ui.muted }, t.offline && styles.tileValueOffline]}>{t.value}</Text>
                  <Text style={styles.tileLabel}>{t.label}</Text>
                </TouchableOpacity>
              ))}
            </View>
          ))}
        </>
      ) : (
        <>
          {/* ---------- Awaiting check-in ---------- */}
          <View style={styles.keyCard}>
            <View style={styles.waitIcon}>
              <Ionicons name="key-outline" size={24} color={ui.gold} />
            </View>
            <Text style={styles.waitTitle}>Get your room key</Text>
            <Text style={styles.waitBody}>
              Enter the check-in code from your confirmation email, or scan the QR pass from the front desk.
            </Text>
            <View style={styles.waitBtns}>
              <TouchableOpacity
                style={[styles.unlockBtn, { flex: 1, marginTop: 0 }]}
                onPress={() => setCodeSheetOpen(true)}
                accessibilityRole="button"
              >
                <Text style={styles.unlockText}>Enter code</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.ghostBtn}
                onPress={() => setScannerOpen(true)}
                accessibilityRole="button"
                accessibilityLabel="Scan QR pass"
              >
                <Ionicons name="qr-code-outline" size={20} color="#FFFFFF" />
                <Text style={styles.ghostText}>Scan</Text>
              </TouchableOpacity>
            </View>
          </View>

          <View style={[uiStyles.card, { marginTop: 16 }]}>
            {onOpenBookStay && (
              <ListRow icon="bed-outline" title="Book a room" sub="See rooms and rates" onPress={onOpenBookStay} />
            )}
            {onOpenChat && (
              <>
                <View style={uiStyles.rowDivider} />
                <ListRow icon="chatbubble-ellipses-outline" title="Message the front desk" onPress={onOpenChat} />
              </>
            )}
            {!!receptionPhone && (
              <>
                <View style={uiStyles.rowDivider} />
                <ListRow icon="call-outline" title="Call reception" sub={receptionPhone} onPress={callReception} />
              </>
            )}
          </View>
        </>
      )}

      {/* ---------- Open requests (only when there are some) ---------- */}
      {openRequests.length > 0 && (
        <>
          <View style={styles.sectionHead}>
            <Text style={[uiStyles.sectionTitle, { marginTop: 0, marginBottom: 0 }]}>In progress</Text>
            <TouchableOpacity onPress={() => onNavigateTab('services')} hitSlop={10} accessibilityRole="button">
              <Text style={styles.link}>See all</Text>
            </TouchableOpacity>
          </View>
          <View style={uiStyles.card}>
            {openRequests.slice(0, 3).map((req, i) => (
              <React.Fragment key={req.id}>
                {i > 0 && <View style={uiStyles.rowDivider} />}
                <ListRow
                  icon={requestIcon(req.type)}
                  title={req.title.charAt(0) + req.title.slice(1).toLowerCase()}
                  sub={`${req.status === 'in_progress' ? 'On the way' : 'Received'} · ${req.timeRequested}`}
                  onPress={() => (onOpenRequestDetail ? onOpenRequestDetail(req.id) : onNavigateTab('services'))}
                />
              </React.Fragment>
            ))}
          </View>
        </>
      )}

      {/* ---------- Check-in code sheet ---------- */}
      <Modal visible={codeSheetOpen} transparent animationType="slide" onRequestClose={() => setCodeSheetOpen(false)}>
        <KeyboardAvoidingView style={styles.sheetOverlay} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <TouchableOpacity style={StyleSheet.absoluteFill} onPress={() => setCodeSheetOpen(false)} accessibilityLabel="Close" />
          <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
            <View style={styles.sheetHandle} />
            <Text style={styles.sheetTitle}>Enter check-in code</Text>
            <Text style={styles.sheetSub}>It’s in your confirmation email, or ask the front desk.</Text>
            <TextInput
              style={styles.codeInput}
              placeholder="e.g. SSCH55WU"
              placeholderTextColor={ui.faint}
              value={checkInCode}
              onChangeText={setCheckInCode}
              autoCapitalize="characters"
              autoCorrect={false}
              autoFocus
              returnKeyType="go"
              onSubmitEditing={submitCode}
              accessibilityLabel="Check-in code"
            />
            <TouchableOpacity style={[uiStyles.primaryBtn, { marginTop: 16 }]} onPress={submitCode} disabled={checkInLoading}>
              {checkInLoading ? <ActivityIndicator color="#FFFFFF" /> : <Text style={uiStyles.primaryBtnText}>Get my key</Text>}
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <QrScannerModal visible={scannerOpen} onClose={() => setScannerOpen(false)} onScan={handleScan} />
    </ScrollView>
  );
};

/* ---------------- list row ---------------- */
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
  /* key card */
  keyCard: {
    marginTop: 20,
    backgroundColor: ui.navy,
    borderRadius: 24,
    padding: 20,
  },
  keyTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  keyLabel: {
    fontFamily: fontFamilies.medium,
    fontSize: 13,
    color: '#94A3B8',
  },
  keyRoom: {
    fontFamily: fontFamilies.bold,
    fontSize: 40,
    color: '#FFFFFF',
    letterSpacing: -1,
    marginTop: 2,
  },
  keyStatus: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(74,222,128,0.12)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
  keyStatusOff: {
    backgroundColor: 'rgba(251,191,36,0.14)',
  },
  keyDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  keyStatusText: {
    fontFamily: fontFamilies.semiBold,
    fontSize: 12,
    color: '#E2E8F0',
  },
  unlockBtn: {
    marginTop: 20,
    height: 56,
    borderRadius: 16,
    backgroundColor: ui.gold,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  unlockBtnOpen: {
    backgroundColor: ui.green,
  },
  unlockText: {
    fontFamily: fontFamilies.bold,
    fontSize: 16,
    color: ui.navy,
  },

  /* awaiting check-in */
  waitIcon: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: 'rgba(254,210,85,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  waitTitle: {
    fontFamily: fontFamilies.bold,
    fontSize: 20,
    color: '#FFFFFF',
    marginTop: 14,
  },
  waitBody: {
    fontFamily: fontFamilies.regular,
    fontSize: 14,
    lineHeight: 20,
    color: '#CBD5E1',
    marginTop: 6,
  },
  waitBtns: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 20,
  },
  ghostBtn: {
    height: 56,
    paddingHorizontal: 18,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.25)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  ghostText: {
    fontFamily: fontFamilies.semiBold,
    fontSize: 15,
    color: '#FFFFFF',
  },

  /* toggles */
  toggleRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 12,
  },
  toggle: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: ui.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: ui.line,
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  toggleDnd: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
  },
  toggleClean: {
    backgroundColor: '#F0FDF4',
    borderColor: '#BBF7D0',
  },
  toggleTitle: {
    fontFamily: fontFamilies.semiBold,
    fontSize: 14,
    color: ui.ink,
  },
  toggleState: {
    fontFamily: fontFamilies.medium,
    fontSize: 12,
    color: ui.muted,
    marginTop: 1,
  },

  /* sections */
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

  /* tiles */
  tileRow: {
    flexDirection: 'row',
    gap: 10,
  },
  tile: {
    flex: 1,
    backgroundColor: ui.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: ui.line,
    paddingVertical: 14,
    alignItems: 'center',
  },
  tileIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: '#F1F4F8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileIconOn: {
    backgroundColor: ui.goldSoft,
  },
  tileIconAction: {
    backgroundColor: '#E8EEF7',
  },
  tileOffline: {
    opacity: 0.55,
    backgroundColor: '#F1F4F8',
  },
  tileIconOffline: {
    backgroundColor: '#E5E9EF',
  },
  tileValueOffline: {
    color: ui.faint,
    fontSize: 13,
  },
  tileOn: {
    borderColor: ui.gold,
  },
  tileValue: {
    fontFamily: fontFamilies.bold,
    fontSize: 15,
    color: ui.ink,
    marginTop: 8,
  },
  tileLabel: {
    fontFamily: fontFamilies.medium,
    fontSize: 12,
    color: ui.muted,
    marginTop: 1,
  },

  /* code sheet */
  sheetOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(11,31,58,0.45)',
  },
  sheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 24,
    paddingTop: 10,
  },
  sheetHandle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#CBD5E1',
    marginBottom: 18,
  },
  sheetTitle: {
    fontFamily: fontFamilies.bold,
    fontSize: 20,
    color: ui.ink,
  },
  sheetSub: {
    fontFamily: fontFamilies.regular,
    fontSize: 14,
    color: ui.muted,
    marginTop: 4,
    marginBottom: 18,
  },
  codeInput: {
    height: 56,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: ui.line,
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 16,
    fontFamily: fontFamilies.bold,
    fontSize: 20,
    letterSpacing: 3,
    color: ui.ink,
    textAlign: 'center',
  },
});
