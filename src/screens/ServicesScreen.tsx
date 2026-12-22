import React, { useState, useCallback } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, ActivityIndicator, RefreshControl } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useGuestStay } from '../context/GuestStayContext';
import { fontFamilies } from '../theme/typography';
import { ui, uiStyles } from '../theme/ui';
import { ServiceRequest } from '../types';
import { StoreItemsSheet } from '../components/StoreItemsSheet';

interface ServicesScreenProps {
  onOpenChat: () => void;
  onOpenDiningMenu?: () => void;
  onOpenRequestDetail?: (requestId: string) => void;
  onOpenHotelInfo?: () => void;
}

type IconName = keyof typeof Ionicons.glyphMap;
type QuickKey = 'dining' | 'store' | 'valet' | 'late_checkout';

const QUICK: { key: QuickKey; icon: IconName; title: string }[] = [
  { key: 'dining', icon: 'restaurant-outline', title: 'In-room dining' },
  { key: 'store', icon: 'cube-outline', title: 'Request items' },
  { key: 'valet', icon: 'car-outline', title: 'Luggage & valet' },
  { key: 'late_checkout', icon: 'time-outline', title: 'Late check-out' },
];

const requestIcon = (type: ServiceRequest['type']): IconName =>
  type === 'dining' ? 'restaurant-outline' : type === 'concierge' ? 'chatbubbles-outline' : type === 'valet' ? 'car-outline' : 'sparkles-outline';

const STATUS_LABEL: Record<ServiceRequest['status'], string> = {
  pending: 'Received',
  in_progress: 'On the way',
  completed: 'Done',
  cancelled: 'Cancelled',
};

export const ServicesScreen: React.FC<ServicesScreenProps> = ({
  onOpenChat,
  onOpenDiningMenu,
  onOpenRequestDetail,
  onOpenHotelInfo,
}) => {
  const { requests, requestHousekeeping, refreshStayData, hasActiveRoom, showToast } = useGuestStay();
  const [dispatching, setDispatching] = useState<QuickKey | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [showPast, setShowPast] = useState(false);
  const [storeOpen, setStoreOpen] = useState(false);

  const openRequests = requests.filter((r) => r.status === 'pending' || r.status === 'in_progress');
  const pastRequests = requests.filter((r) => r.status === 'completed' || r.status === 'cancelled');

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await refreshStayData();
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    } finally {
      setRefreshing(false);
    }
  }, [refreshStayData]);

  const handleQuick = async (key: QuickKey) => {
    if (!hasActiveRoom) {
      showToast('Check-in required', 'Room services start once you’re checked in.', 'alert');
      return;
    }
    setDispatching(key);
    try {
      if (key === 'dining') onOpenDiningMenu?.();
      else if (key === 'store') setStoreOpen(true);
      else if (key === 'valet') await requestHousekeeping('Luggage & Valet Porter', 'Vehicle retrieval & porter dispatch');
      else await requestHousekeeping('Late Checkout Request', 'Guest would like a later check-out time — please confirm availability');
    } finally {
      setDispatching(null);
    }
  };

  const renderRequests = (list: ServiceRequest[]) =>
    list.map((req, i) => (
      <React.Fragment key={req.id}>
        {i > 0 && <View style={uiStyles.rowDivider} />}
        <ListRow
          icon={requestIcon(req.type)}
          title={req.title}
          sub={`${STATUS_LABEL[req.status]} · ${req.timeRequested}`}
          muted={req.status === 'cancelled'}
          onPress={onOpenRequestDetail ? () => onOpenRequestDetail(req.id) : undefined}
        />
      </React.Fragment>
    ));

  return (
    <ScrollView
      style={uiStyles.screen}
      contentContainerStyle={uiStyles.scroll}
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={ui.navy} colors={[ui.navy]} />}
    >
      <Text style={uiStyles.pageTitle}>Services</Text>
      <Text style={uiStyles.pageSub}>Ask for anything during your stay</Text>

      {hasActiveRoom ? (
        <>
          <Text style={uiStyles.sectionTitle}>Request something</Text>
          <View style={styles.grid}>
            {QUICK.map((q) => (
              <TouchableOpacity
                key={q.key}
                style={[uiStyles.card, styles.gridCard]}
                onPress={() => handleQuick(q.key)}
                disabled={dispatching !== null}
                activeOpacity={0.8}
                accessibilityRole="button"
                accessibilityLabel={q.title}
                accessibilityState={{ disabled: dispatching !== null, busy: dispatching === q.key }}
              >
                <View style={uiStyles.iconBubble}>
                  {dispatching === q.key ? (
                    <ActivityIndicator size="small" color={ui.navy} />
                  ) : (
                    <Ionicons name={q.icon} size={18} color={ui.navy} />
                  )}
                </View>
                <Text style={styles.gridTitle} numberOfLines={2}>
                  {q.title}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={uiStyles.sectionTitle}>Your requests</Text>
          {requests.length === 0 ? (
            <Text style={styles.empty}>No requests yet.</Text>
          ) : (
            <>
              {openRequests.length > 0 ? (
                <View style={uiStyles.card}>{renderRequests(openRequests)}</View>
              ) : (
                <Text style={styles.empty}>Nothing in progress.</Text>
              )}
              {pastRequests.length > 0 && (
                <>
                  <TouchableOpacity
                    style={styles.toggle}
                    onPress={() => setShowPast((v) => !v)}
                    accessibilityRole="button"
                    accessibilityState={{ expanded: showPast }}
                  >
                    <Text style={styles.toggleText}>
                      {showPast ? 'Hide past requests' : `Show past requests (${pastRequests.length})`}
                    </Text>
                    <Ionicons name={showPast ? 'chevron-up' : 'chevron-down'} size={16} color={ui.navy} />
                  </TouchableOpacity>
                  {showPast && <View style={uiStyles.card}>{renderRequests(pastRequests)}</View>}
                </>
              )}
            </>
          )}
        </>
      ) : (
        <View style={[uiStyles.card, styles.inactive]}>
          <View style={[uiStyles.iconBubble, { backgroundColor: ui.goldSoft }]}>
            <Ionicons name="sparkles-outline" size={18} color={ui.navy} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={uiStyles.rowTitle}>Room services start when you check in</Text>
            <Text style={uiStyles.rowSub}>Until then, the front desk is happy to help.</Text>
          </View>
        </View>
      )}

      <Text style={uiStyles.sectionTitle}>Help</Text>
      <View style={uiStyles.card}>
        <ListRow icon="chatbubble-ellipses-outline" title="Message the front desk" onPress={onOpenChat} />
        {onOpenHotelInfo && (
          <>
            <View style={uiStyles.rowDivider} />
            <ListRow icon="information-circle-outline" title="Hotel info & FAQs" onPress={onOpenHotelInfo} />
          </>
        )}
      </View>
      <StoreItemsSheet visible={storeOpen} onClose={() => setStoreOpen(false)} />
    </ScrollView>
  );
};

/* ---------------- list row ---------------- */
const ListRow: React.FC<{
  icon: IconName;
  title: string;
  sub?: string;
  muted?: boolean;
  onPress?: () => void;
}> = ({ icon, title, sub, muted, onPress }) => (
  <TouchableOpacity
    style={uiStyles.rowItem}
    onPress={onPress}
    disabled={!onPress}
    activeOpacity={0.7}
    accessibilityRole="button"
  >
    <View style={uiStyles.iconBubble}>
      <Ionicons name={icon} size={18} color={muted ? ui.faint : ui.navy} />
    </View>
    <View style={{ flex: 1, paddingVertical: 12 }}>
      <Text style={[uiStyles.rowTitle, muted && { color: ui.faint }]} numberOfLines={1}>
        {title}
      </Text>
      {!!sub && (
        <Text style={[uiStyles.rowSub, muted && { color: ui.faint }]} numberOfLines={1}>
          {sub}
        </Text>
      )}
    </View>
    {!!onPress && <Ionicons name="chevron-forward" size={18} color={ui.faint} />}
  </TouchableOpacity>
);

const styles = StyleSheet.create({
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  gridCard: {
    width: '47.5%',
    flexGrow: 1,
    padding: 16,
    minHeight: 96,
    gap: 10,
    justifyContent: 'space-between',
  },
  gridTitle: {
    fontFamily: fontFamilies.semiBold,
    fontSize: 15,
    color: ui.ink,
  },
  empty: {
    fontFamily: fontFamilies.regular,
    fontSize: 14,
    color: ui.muted,
  },
  toggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 44,
    marginTop: 4,
    alignSelf: 'flex-start',
  },
  toggleText: {
    fontFamily: fontFamilies.semiBold,
    fontSize: 14,
    color: ui.navy,
  },
  inactive: {
    marginTop: 20,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
});
