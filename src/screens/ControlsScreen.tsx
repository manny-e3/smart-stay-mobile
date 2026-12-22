import React, { useState, useCallback } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, RefreshControl, Switch } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useGuestStay } from '../context/GuestStayContext';
import { fontFamilies } from '../theme/typography';
import { ui, uiStyles } from '../theme/ui';
import { ClimateMode, FanSpeed } from '../types';

interface ControlsScreenProps {
  onOpenVoiceAssistant?: () => void;
}

type IconName = keyof typeof Ionicons.glyphMap;

const MODES: { id: ClimateMode; label: string }[] = [
  { id: 'cool', label: 'Cool' },
  { id: 'heat', label: 'Heat' },
  { id: 'eco', label: 'Eco' },
  { id: 'fan', label: 'Fan' },
];

const FAN_SPEEDS: { id: FanSpeed; label: string }[] = [
  { id: 'auto', label: 'Auto' },
  { id: 'low', label: 'Low' },
  { id: 'med', label: 'Med' },
  { id: 'high', label: 'High' },
];

const BRIGHTNESS = [25, 50, 75, 100];

export const ControlsScreen: React.FC<ControlsScreenProps> = ({ onOpenVoiceAssistant }) => {
  const {
    hasActiveRoom,
    climate,
    adjustTargetTemp,
    setClimateMode,
    setFanSpeed,
    toggleAcPower,
    light,
    toggleLightPower,
    setLightBrightness,
    tv,
    toggleTvPower,
    adjustTvVolume,
    toggleTvMute,
    fridge,
    toggleFridgePower,
    adjustFridgeTemp,
    sendDeviceCommand,
    refreshStayData,
    isDeviceOnline,
  } = useGuestStay();

  const [refreshing, setRefreshing] = useState(false);
  const [curtainClosed, setCurtainClosed] = useState(true);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await refreshStayData();
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    } finally {
      setRefreshing(false);
    }
  }, [refreshStayData]);

  const setCurtain = (closed: boolean) => {
    setCurtainClosed(closed);
    sendDeviceCommand('curtain', { action: closed ? 'close' : 'open', position: closed ? 0 : 100 });
  };

  // Devices whose room controller isn't reporting can't be controlled: show "Offline" and disable them
  const acLive = isDeviceOnline('thermostat');
  const lightLive = isDeviceOnline('light');
  const tvLive = isDeviceOnline('tv');
  const fridgeLive = isDeviceOnline('fridge');
  const curtainLive = isDeviceOnline('curtain');
  const acOn = acLive && climate.power !== false;
  const lightOn = lightLive && light.power;
  const tvOn = tvLive && tv.power;
  const fridgeOn = fridgeLive && fridge.power;
  const anyOffline = !acLive || !lightLive || !tvLive || !fridgeLive;

  return (
    <ScrollView
      style={uiStyles.screen}
      contentContainerStyle={uiStyles.scroll}
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={ui.navy} colors={[ui.navy]} />}
    >
      <Text style={uiStyles.pageTitle}>Room controls</Text>
      <Text style={uiStyles.pageSub}>{hasActiveRoom ? 'Set your room just the way you like it' : 'Available once you check in'}</Text>

      {!hasActiveRoom ? (
        <View style={[uiStyles.card, styles.empty]}>
          <View style={[uiStyles.iconBubble, styles.emptyIcon]}>
            <Ionicons name="options-outline" size={24} color={ui.navy} />
          </View>
          <Text style={styles.emptyTitle}>Controls unlock when you check in</Text>
          <Text style={styles.emptySub}>AC, lights, TV and fridge will appear here.</Text>
        </View>
      ) : (
        <>
          {anyOffline && (
            <View style={styles.offlineBanner} accessibilityRole="alert">
              <Ionicons name="cloud-offline-outline" size={16} color={ui.navy} />
              <Text style={styles.offlineText}>
                Some room devices aren’t connected right now, so they can’t be controlled. Pull down to check again, or call the front desk.
              </Text>
            </View>
          )}

          {/* Climate */}
          <View style={[uiStyles.card, styles.card, styles.firstCard]}>
            <DeviceHeader icon="thermometer-outline" name="Climate" state={acOn ? 'On' : 'Off'} on={acOn} onToggle={toggleAcPower} offline={!acLive} />

            <View style={[styles.tempRow, !acOn && styles.dim]}>
              <RoundButton icon="remove" label="Lower temperature" onPress={() => adjustTargetTemp(-1)} disabled={!acOn} />
              <Text style={styles.tempValue}>{climate.targetTemp}°</Text>
              <RoundButton icon="add" label="Raise temperature" onPress={() => adjustTargetTemp(1)} disabled={!acOn} />
            </View>

            <View style={!acOn && styles.dim}>
              <Segmented options={MODES} value={climate.mode} onChange={setClimateMode} disabled={!acOn} label="Mode" />
              <Text style={styles.segLabel}>Fan</Text>
              <Segmented options={FAN_SPEEDS} value={climate.fanSpeed} onChange={setFanSpeed} disabled={!acOn} label="Fan speed" />
            </View>
          </View>

          {/* Lights */}
          <View style={[uiStyles.card, styles.card]}>
            <DeviceHeader
              icon="bulb-outline"
              name="Lights"
              state={lightOn ? `${light.brightness}%` : 'Off'}
              on={lightOn}
              onToggle={toggleLightPower}
              offline={!lightLive}
            />
            <View style={[styles.secondary, !lightOn && styles.dim]}>
              <Segmented
                options={BRIGHTNESS.map((b) => ({ id: b, label: `${b}%` }))}
                value={light.brightness}
                onChange={setLightBrightness}
                disabled={!lightOn}
                label="Brightness"
              />
            </View>
          </View>

          {/* TV */}
          <View style={[uiStyles.card, styles.card]}>
            <DeviceHeader icon="tv-outline" name="TV" state={tvOn ? 'On' : 'Off'} on={tvOn} onToggle={toggleTvPower} offline={!tvLive} />
            <View style={[styles.secondary, styles.inlineRow, !tvOn && styles.dim]}>
              <Text style={styles.inlineLabel}>{tv.muted ? 'Muted' : `Volume ${tv.volume}`}</Text>
              <RoundButton icon="remove" label="Volume down" onPress={() => adjustTvVolume(-2)} disabled={!tvOn} small />
              <RoundButton icon="add" label="Volume up" onPress={() => adjustTvVolume(2)} disabled={!tvOn} small />
              <RoundButton
                icon={tv.muted ? 'volume-mute' : 'volume-medium-outline'}
                label={tv.muted ? 'Unmute' : 'Mute'}
                onPress={toggleTvMute}
                disabled={!tvOn}
                active={tv.muted}
                small
              />
            </View>
          </View>

          {/* Fridge */}
          <View style={[uiStyles.card, styles.card]}>
            <DeviceHeader
              icon="snow-outline"
              name="Fridge"
              state={fridgeOn ? `${fridge.temp}°` : 'Off'}
              on={fridgeOn}
              onToggle={toggleFridgePower}
              offline={!fridgeLive}
            />
            <View style={[styles.secondary, styles.inlineRow, !fridgeOn && styles.dim]}>
              <Text style={styles.inlineLabel}>Temperature</Text>
              <RoundButton icon="remove" label="Colder" onPress={() => adjustFridgeTemp(-1)} disabled={!fridgeOn} small />
              <RoundButton icon="add" label="Warmer" onPress={() => adjustFridgeTemp(1)} disabled={!fridgeOn} small />
            </View>
          </View>

          {/* Curtains */}
          <View style={[uiStyles.card, styles.card]}>
            <View style={styles.header}>
              <View style={uiStyles.iconBubble}>
                <Ionicons name="reorder-four-outline" size={18} color={ui.navy} />
              </View>
              <View style={styles.flex}>
                <Text style={uiStyles.rowTitle}>Curtains</Text>
                {!curtainLive && <Text style={[uiStyles.rowSub, styles.offlineSub]}>Offline</Text>}
              </View>
              <View style={[styles.curtainSeg, !curtainLive && styles.dim]}>
                <Segmented
                  options={[
                    { id: 'open', label: 'Open' },
                    { id: 'closed', label: 'Close' },
                  ]}
                  value={curtainClosed ? 'closed' : 'open'}
                  onChange={(v) => setCurtain(v === 'closed')}
                  disabled={!curtainLive}
                  label="Curtains"
                />
              </View>
            </View>
          </View>

          {onOpenVoiceAssistant && (
            <TouchableOpacity
              style={[uiStyles.card, styles.card, uiStyles.rowItem]}
              onPress={onOpenVoiceAssistant}
              activeOpacity={0.7}
              accessibilityRole="button"
            >
              <View style={uiStyles.iconBubble}>
                <Ionicons name="mic-outline" size={18} color={ui.navy} />
              </View>
              <Text style={[uiStyles.rowTitle, styles.flex]}>Voice control</Text>
              <Ionicons name="chevron-forward" size={18} color={ui.faint} />
            </TouchableOpacity>
          )}
        </>
      )}
    </ScrollView>
  );
};

/* ---------------- pieces ---------------- */

const DeviceHeader: React.FC<{
  icon: IconName;
  name: string;
  state: string;
  on: boolean;
  onToggle: () => void;
  offline?: boolean;
}> = ({ icon, name, state, on, onToggle, offline }) => (
  <View style={styles.header}>
    <View style={[uiStyles.iconBubble, on && styles.bubbleOn, offline && styles.dim]}>
      <Ionicons name={offline ? 'cloud-offline-outline' : icon} size={18} color={offline ? ui.faint : ui.navy} />
    </View>
    <View style={styles.flex}>
      <Text style={[uiStyles.rowTitle, offline && { color: ui.muted }]}>{name}</Text>
      <Text style={[uiStyles.rowSub, offline && styles.offlineSub]}>{offline ? 'Offline' : state}</Text>
    </View>
    <Switch
      value={on}
      onValueChange={onToggle}
      disabled={offline}
      trackColor={{ false: ui.line, true: ui.navy }}
      thumbColor="#FFFFFF"
      ios_backgroundColor={ui.line}
      accessibilityLabel={offline ? `${name} power, offline` : `${name} power`}
      accessibilityState={{ checked: on, disabled: Boolean(offline) }}
    />
  </View>
);

const RoundButton: React.FC<{
  icon: IconName;
  label: string;
  onPress: () => void;
  disabled?: boolean;
  active?: boolean;
  small?: boolean;
}> = ({ icon, label, onPress, disabled, active, small }) => (
  <TouchableOpacity
    style={[styles.round, small && styles.roundSmall, active && styles.roundActive]}
    onPress={onPress}
    disabled={disabled}
    activeOpacity={0.7}
    accessibilityRole="button"
    accessibilityLabel={label}
    accessibilityState={{ disabled: !!disabled, selected: !!active }}
    hitSlop={small ? 4 : 0}
  >
    <Ionicons name={icon} size={small ? 20 : 24} color={active ? ui.red : ui.navy} />
  </TouchableOpacity>
);

function Segmented<T extends string | number>({
  options,
  value,
  onChange,
  disabled,
  label,
}: {
  options: { id: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  disabled?: boolean;
  label: string;
}) {
  return (
    <View style={styles.seg} accessibilityRole="radiogroup" accessibilityLabel={label}>
      {options.map((o) => {
        const selected = o.id === value;
        return (
          <TouchableOpacity
            key={String(o.id)}
            style={[styles.segItem, selected && styles.segItemOn]}
            onPress={() => onChange(o.id)}
            disabled={disabled}
            activeOpacity={0.8}
            accessibilityRole="radio"
            accessibilityLabel={`${label} ${o.label}`}
            accessibilityState={{ selected, disabled: !!disabled }}
          >
            <Text style={[styles.segText, selected && styles.segTextOn]}>{o.label}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  offlineBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: ui.goldSoft,
    borderRadius: 14,
    padding: 12,
    marginTop: 12,
  },
  offlineText: {
    flex: 1,
    color: ui.navy,
    fontSize: 12,
    lineHeight: 17,
  },
  offlineSub: {
    color: ui.red,
    fontWeight: '600',
  },
  flex: { flex: 1 },
  dim: { opacity: 0.45 },
  card: { marginTop: 12, padding: 16 },
  firstCard: { marginTop: 20 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 },
  bubbleOn: { backgroundColor: ui.goldSoft },
  secondary: { marginTop: 14 },

  tempRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginVertical: 18,
    paddingHorizontal: 8,
  },
  tempValue: { fontFamily: fontFamilies.bold, fontSize: 56, color: ui.ink, letterSpacing: -1.5 },

  round: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#F1F4F8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  roundSmall: { width: 44, height: 44, borderRadius: 22 },
  roundActive: { backgroundColor: ui.redSoft },

  inlineRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  inlineLabel: { flex: 1, fontFamily: fontFamilies.medium, fontSize: 14, color: ui.text },

  segLabel: { fontFamily: fontFamilies.medium, fontSize: 13, color: ui.muted, marginTop: 14, marginBottom: 8 },
  seg: { flexDirection: 'row', backgroundColor: '#F1F4F8', borderRadius: 12, padding: 3 },
  segItem: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 10, paddingHorizontal: 6 },
  segItemOn: { backgroundColor: ui.card, borderWidth: 1, borderColor: ui.line },
  segText: { fontFamily: fontFamilies.semiBold, fontSize: 13, color: ui.muted },
  segTextOn: { color: ui.navy },
  curtainSeg: { width: 150 },

  empty: { marginTop: 20, padding: 28, alignItems: 'center' },
  emptyIcon: { width: 56, height: 56, borderRadius: 18, marginBottom: 14 },
  emptyTitle: { fontFamily: fontFamilies.bold, fontSize: 16, color: ui.ink, textAlign: 'center' },
  emptySub: { fontFamily: fontFamilies.regular, fontSize: 14, color: ui.muted, textAlign: 'center', marginTop: 6 },
});
