import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  TextInput,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { guestApi, StoreItem } from '../services/guestApi';
import { useGuestStay } from '../context/GuestStayContext';
import { fontFamilies } from '../theme/typography';
import { ui, uiStyles } from '../theme/ui';

/** Lets a checked-in guest ask for store items (toiletries, towels, snacks…) the hotel has in stock. */
export const StoreItemsSheet: React.FC<{ visible: boolean; onClose: () => void }> = ({ visible, onClose }) => {
  const { showToast, refreshStayData } = useGuestStay();
  const insets = useSafeAreaInsets();
  const [items, setItems] = useState<StoreItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [qty, setQty] = useState<Record<number, number>>({});
  const [note, setNote] = useState('');
  const [sending, setSending] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await guestApi.getStoreItems();
      if (res.success && res.data) setItems(res.data);
      else setLoadError(res.message || 'Couldn’t load items.');
    } catch {
      setLoadError('Couldn’t reach the hotel.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (visible) load();
  }, [visible, load]);

  const grouped = useMemo(() => {
    const map = new Map<string, StoreItem[]>();
    for (const it of items) {
      const key = it.category || 'Other';
      map.set(key, [...(map.get(key) || []), it]);
    }
    return [...map.entries()];
  }, [items]);

  const chosen = Object.entries(qty).filter(([, q]) => q > 0);
  const totalCount = chosen.reduce((s, [, q]) => s + q, 0);

  const change = (item: StoreItem, delta: number) =>
    setQty((prev) => ({ ...prev, [item.id]: Math.max(0, Math.min(item.maxQty, (prev[item.id] || 0) + delta)) }));

  const close = () => {
    if (sending) return;
    onClose();
  };

  const send = async () => {
    if (!chosen.length) return;
    setSending(true);
    try {
      const res = await guestApi.requestStoreItems(
        chosen.map(([id, q]) => ({ itemId: Number(id), quantity: q })),
        note.trim()
      );
      if (res.success) {
        showToast('Request Sent', 'Staff will bring your items to your room.', 'success');
        setQty({});
        setNote('');
        refreshStayData();
        onClose();
      } else {
        showToast('Not Sent', res.message || 'Please try again.', 'alert');
        load(); // stock may have changed
      }
    } catch {
      showToast('Not Sent', 'Couldn’t reach the hotel. Please try again.', 'alert');
    } finally {
      setSending(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={close}>
      <KeyboardAvoidingView style={styles.overlay} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <TouchableOpacity style={StyleSheet.absoluteFill} onPress={close} accessibilityLabel="Close" />
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
          <View style={styles.head}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>Request items</Text>
              <Text style={styles.sub}>Delivered to your room by our staff.</Text>
            </View>
            <TouchableOpacity onPress={close} style={styles.close} accessibilityRole="button" accessibilityLabel="Close">
              <Ionicons name="close" size={20} color={ui.navy} />
            </TouchableOpacity>
          </View>

          {loading ? (
            <ActivityIndicator color={ui.navy} style={{ marginVertical: 40 }} />
          ) : loadError ? (
            <View style={styles.empty}>
              <Text style={styles.emptyText}>{loadError}</Text>
              <TouchableOpacity onPress={load} style={[uiStyles.secondaryBtn, { marginTop: 12, paddingHorizontal: 20 }]}>
                <Text style={uiStyles.secondaryBtnText}>Try again</Text>
              </TouchableOpacity>
            </View>
          ) : items.length === 0 ? (
            <View style={styles.empty}>
              <Ionicons name="cube-outline" size={28} color={ui.faint} />
              <Text style={styles.emptyText}>Nothing available to request right now.</Text>
            </View>
          ) : (
            <ScrollView style={{ flexGrow: 0 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              {grouped.map(([category, list]) => (
                <View key={category} style={{ marginBottom: 14 }}>
                  <Text style={styles.category}>{category}</Text>
                  <View style={uiStyles.card}>
                    {list.map((it, i) => {
                      const q = qty[it.id] || 0;
                      return (
                        <React.Fragment key={it.id}>
                          {i > 0 && <View style={[uiStyles.rowDivider, { marginLeft: 16 }]} />}
                          <View style={styles.itemRow}>
                            <View style={{ flex: 1 }}>
                              <Text style={uiStyles.rowTitle}>{it.name}</Text>
                              <Text style={uiStyles.rowSub}>Up to {it.maxQty}</Text>
                            </View>
                            <View style={styles.stepper}>
                              <TouchableOpacity
                                style={[styles.stepBtn, q === 0 && { opacity: 0.35 }]}
                                onPress={() => change(it, -1)}
                                disabled={q === 0}
                                accessibilityRole="button"
                                accessibilityLabel={`Fewer ${it.name}`}
                              >
                                <Ionicons name="remove" size={18} color={ui.navy} />
                              </TouchableOpacity>
                              <Text style={styles.qty}>{q}</Text>
                              <TouchableOpacity
                                style={[styles.stepBtn, q >= it.maxQty && { opacity: 0.35 }]}
                                onPress={() => change(it, 1)}
                                disabled={q >= it.maxQty}
                                accessibilityRole="button"
                                accessibilityLabel={`More ${it.name}`}
                              >
                                <Ionicons name="add" size={18} color={ui.navy} />
                              </TouchableOpacity>
                            </View>
                          </View>
                        </React.Fragment>
                      );
                    })}
                  </View>
                </View>
              ))}
              <TextInput
                style={styles.note}
                placeholder="Anything else? (optional)"
                placeholderTextColor={ui.faint}
                value={note}
                onChangeText={setNote}
                maxLength={300}
              />
            </ScrollView>
          )}

          <TouchableOpacity
            style={[uiStyles.primaryBtn, { marginTop: 12 }, (!totalCount || sending) && { opacity: 0.45 }]}
            onPress={send}
            disabled={!totalCount || sending}
            accessibilityRole="button"
          >
            {sending ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={uiStyles.primaryBtnText}>{totalCount ? `Request ${totalCount} item${totalCount > 1 ? 's' : ''}` : 'Choose items'}</Text>
            )}
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(11,31,58,0.45)' },
  sheet: {
    backgroundColor: ui.canvas,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 20,
    paddingTop: 20,
    maxHeight: '88%',
  },
  head: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 16 },
  title: { fontFamily: fontFamilies.bold, fontSize: 20, color: ui.ink },
  sub: { fontFamily: fontFamilies.regular, fontSize: 13, color: ui.muted, marginTop: 2 },
  close: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: ui.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  category: { fontFamily: fontFamilies.semiBold, fontSize: 13, color: ui.muted, marginBottom: 8 },
  itemRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 10, minHeight: 60 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  stepBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#F1F4F8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  qty: { fontFamily: fontFamilies.bold, fontSize: 16, color: ui.ink, minWidth: 22, textAlign: 'center' },
  note: {
    height: 48,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: ui.line,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    fontFamily: fontFamilies.medium,
    fontSize: 14,
    color: ui.ink,
    marginBottom: 4,
  },
  empty: { alignItems: 'center', paddingVertical: 36, gap: 8 },
  emptyText: { fontFamily: fontFamilies.medium, fontSize: 14, color: ui.muted, textAlign: 'center' },
});
