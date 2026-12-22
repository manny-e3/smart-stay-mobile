import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  ScrollView,
  Image,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { useGuestStay } from '../context/GuestStayContext';
import { guestApi, DiningMenu, DiningMenuItem, DiningOrder } from '../services/guestApi';
import { ui } from '../theme/ui';

interface DiningOrderModalProps {
  visible: boolean;
  onClose: () => void;
}

type Tab = 'food' | 'drinks' | 'orders';
type Step = 'menu' | 'tray';

const DELIVERY_OPTIONS = ['As soon as possible', 'In 30 minutes', 'In 1 hour'];
const ACTIVE_STATUSES = ['sent_to_kitchen', 'preparing', 'on_the_way'];

const formatMoney = (amount: number, currency: string) => {
  try {
    return new Intl.NumberFormat('en-NG', { style: 'currency', currency, maximumFractionDigits: 0 }).format(amount);
  } catch {
    return `${currency} ${Math.round(amount).toLocaleString()}`;
  }
};

const haptic = () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});

/**
 * In-room dining: the hotel's food & drinks menu. The order is priced by the hotel, added to the
 * guest's room bill and sent to the room service kitchen, where the ticket prints.
 */
export const DiningOrderModal: React.FC<DiningOrderModalProps> = ({ visible, onClose }) => {
  const { hasActiveRoom, reservation, showToast } = useGuestStay();
  const insets = useSafeAreaInsets();

  const [menu, setMenu] = useState<DiningMenu | null>(null);
  const [menuError, setMenuError] = useState<string | null>(null);
  const [loadingMenu, setLoadingMenu] = useState(true);
  const [orders, setOrders] = useState<DiningOrder[]>([]);
  const [tab, setTab] = useState<Tab>('food');
  const [step, setStep] = useState<Step>('menu');
  const [categoryId, setCategoryId] = useState<number | null>(null);
  const [cart, setCart] = useState<Record<number, number>>({});
  const [notes, setNotes] = useState('');
  const [delivery, setDelivery] = useState(DELIVERY_OPTIONS[0]);
  const [sending, setSending] = useState(false);
  const [cancellingId, setCancellingId] = useState<number | null>(null);

  const loadOrders = useCallback(() => {
    return guestApi.getDiningOrders().then((res) => {
      if (res.success && res.data) setOrders(res.data);
    });
  }, []);

  const loadMenu = useCallback(() => {
    return guestApi.getDiningMenu().then((res) => {
      if (res.success && res.data) {
        setMenu(res.data);
        setMenuError(null);
      } else {
        setMenuError(res.message || 'We couldn’t load the menu.');
      }
      setLoadingMenu(false);
    });
  }, []);

  // Fresh menu and order status every time the sheet opens
  useEffect(() => {
    if (!visible) return;
    loadMenu();
    if (hasActiveRoom) loadOrders();
  }, [visible, hasActiveRoom, loadMenu, loadOrders]);

  // While an order is on its way, keep its status current
  const hasActiveOrder = orders.some((o) => ACTIVE_STATUSES.includes(o.status));
  useEffect(() => {
    if (!visible || !hasActiveOrder) return;
    const t = setInterval(loadOrders, 20000);
    return () => clearInterval(t);
  }, [visible, hasActiveOrder, loadOrders]);

  const currency = menu?.currency || 'NGN';
  const money = (n: number) => formatMoney(n, currency);
  const itemsById = useMemo(() => new Map((menu?.items || []).map((i) => [i.id, i])), [menu]);

  const section: 'food' | 'drinks' = tab === 'drinks' ? 'drinks' : 'food';
  const sectionCategories = useMemo(() => (menu?.categories || []).filter((c) => c.section === section), [menu, section]);
  const visibleItems = useMemo(
    () => (menu?.items || []).filter((i) => i.section === section && (categoryId == null || i.categoryId === categoryId)),
    [menu, section, categoryId]
  );

  const lines = Object.entries(cart)
    .map(([id, qty]) => ({ item: itemsById.get(Number(id)), qty }))
    .filter((l): l is { item: DiningMenuItem; qty: number } => Boolean(l.item) && l.qty > 0);
  const count = lines.reduce((s, l) => s + l.qty, 0);
  const subtotal = lines.reduce((s, l) => s + l.item.price * l.qty, 0);
  const tax = lines.reduce((s, l) => s + (l.item.price * l.qty * (l.item.taxRate || 0)) / 100, 0);

  const changeQty = (id: number, delta: number) => {
    haptic();
    setCart((prev) => {
      const next = Math.max(0, Math.min(20, (prev[id] || 0) + delta));
      const copy = { ...prev };
      if (next === 0) delete copy[id];
      else copy[id] = next;
      return copy;
    });
  };

  const switchTab = (t: Tab) => {
    setTab(t);
    setCategoryId(null);
    setStep('menu');
    if (t === 'orders') loadOrders();
  };

  const placeOrder = async () => {
    if (!lines.length || sending) return;
    setSending(true);
    const res = await guestApi.placeDiningOrder({
      items: lines.map((l) => ({ menuItemId: l.item.id, quantity: l.qty })),
      notes: notes.trim() || undefined,
      deliveryTime: delivery,
    });
    setSending(false);
    if (res.success && res.data) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      showToast('Order placed', `The kitchen has your order. ${money(res.data.total)} was added to your room bill.`, 'success');
      setCart({});
      setNotes('');
      setDelivery(DELIVERY_OPTIONS[0]);
      setOrders((prev) => [res.data as DiningOrder, ...prev]);
      setStep('menu');
      setTab('orders');
    } else {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
      showToast('Order not sent', res.message || 'We couldn’t reach the kitchen. Please try again.', 'alert');
      // A price or availability change: refresh the menu so the tray matches
      loadMenu();
    }
  };

  const cancelOrder = async (order: DiningOrder) => {
    setCancellingId(order.id);
    const res = await guestApi.cancelDiningOrder(order.id);
    setCancellingId(null);
    if (res.success) {
      showToast('Order cancelled', 'It has been taken off your room bill.', 'info');
    } else {
      showToast('Can’t cancel', res.message || 'Please call room service.', 'alert');
    }
    loadOrders();
  };

  const activeOrders = orders.filter((o) => ACTIVE_STATUSES.includes(o.status)).length;

  /* ---------- pieces ---------- */

  const renderItem = (item: DiningMenuItem) => {
    const qty = cart[item.id] || 0;
    const img = guestApi.resolveMediaUrl(item.imageUrl);
    return (
      <View key={item.id} style={styles.itemCard}>
        {img ? (
          <Image source={{ uri: img }} style={styles.itemImage} />
        ) : (
          <View style={[styles.itemImage, styles.itemImageEmpty]}>
            <Ionicons name={item.section === 'drinks' ? 'wine-outline' : 'restaurant-outline'} size={22} color={ui.faint} />
          </View>
        )}
        <View style={styles.itemBody}>
          <Text style={styles.itemName} numberOfLines={2}>
            {item.name}
          </Text>
          {item.description ? (
            <Text style={styles.itemDesc} numberOfLines={2}>
              {item.description}
            </Text>
          ) : null}
          <View style={styles.itemFooter}>
            <Text style={styles.itemPrice}>{money(item.price)}</Text>
            {qty === 0 ? (
              <TouchableOpacity
                style={[styles.addBtn, !hasActiveRoom && styles.disabled]}
                onPress={() => changeQty(item.id, 1)}
                disabled={!hasActiveRoom}
                accessibilityRole="button"
                accessibilityLabel={`Add ${item.name}`}
              >
                <Ionicons name="add" size={16} color={ui.navy} />
                <Text style={styles.addText}>Add</Text>
              </TouchableOpacity>
            ) : (
              <Stepper qty={qty} name={item.name} onMinus={() => changeQty(item.id, -1)} onPlus={() => changeQty(item.id, 1)} />
            )}
          </View>
        </View>
      </View>
    );
  };

  const renderMenu = () => {
    if (loadingMenu) {
      return (
        <View style={styles.centerBox}>
          <ActivityIndicator color={ui.navy} />
        </View>
      );
    }
    if (menuError || !menu) {
      return (
        <View style={styles.centerBox}>
          <Ionicons name="cloud-offline-outline" size={28} color={ui.faint} />
          <Text style={styles.emptyText}>{menuError || 'The menu is not available right now.'}</Text>
          <TouchableOpacity style={styles.retryBtn} onPress={loadMenu}>
            <Text style={styles.retryText}>Try again</Text>
          </TouchableOpacity>
        </View>
      );
    }
    return (
      <>
        {sectionCategories.length > 1 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.catRow}>
            {[{ id: null as number | null, name: 'All' }, ...sectionCategories].map((c) => {
              const active = categoryId === c.id;
              return (
                <TouchableOpacity
                  key={c.id ?? 'all'}
                  style={[styles.chip, active && styles.chipActive]}
                  onPress={() => setCategoryId(c.id)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                >
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>{c.name}</Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        )}
        {visibleItems.length === 0 ? (
          <View style={styles.centerBox}>
            <Ionicons name={section === 'drinks' ? 'wine-outline' : 'restaurant-outline'} size={28} color={ui.faint} />
            <Text style={styles.emptyText}>No {section === 'drinks' ? 'drinks' : 'food'} on the menu right now.</Text>
          </View>
        ) : (
          visibleItems.map(renderItem)
        )}
      </>
    );
  };

  const renderTray = () => (
    <>
      <TouchableOpacity style={styles.backRow} onPress={() => setStep('menu')} accessibilityRole="button">
        <Ionicons name="chevron-back" size={18} color={ui.navy} />
        <Text style={styles.backText}>Add more</Text>
      </TouchableOpacity>
      {lines.map(({ item, qty }) => (
        <View key={item.id} style={styles.trayLine}>
          <View style={{ flex: 1 }}>
            <Text style={styles.itemName}>{item.name}</Text>
            <Text style={styles.itemDesc}>{money(item.price)} each</Text>
          </View>
          <Stepper qty={qty} name={item.name} onMinus={() => changeQty(item.id, -1)} onPlus={() => changeQty(item.id, 1)} />
        </View>
      ))}

      <Text style={styles.label}>Delivery</Text>
      <View style={styles.chipWrap}>
        {DELIVERY_OPTIONS.map((opt) => {
          const active = delivery === opt;
          return (
            <TouchableOpacity
              key={opt}
              style={[styles.chip, active && styles.chipActive]}
              onPress={() => setDelivery(opt)}
              accessibilityRole="radio"
              accessibilityState={{ selected: active }}
            >
              <Text style={[styles.chipText, active && styles.chipTextActive]}>{opt}</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <Text style={styles.label}>Note for the kitchen (optional)</Text>
      <TextInput
        style={styles.input}
        value={notes}
        onChangeText={setNotes}
        placeholder="e.g. No onions, extra pepper, allergies"
        placeholderTextColor={ui.faint}
        multiline
        maxLength={300}
        textAlignVertical="top"
      />

      <View style={styles.totals}>
        <Row label="Subtotal" value={money(subtotal)} />
        {tax > 0 && <Row label="Tax" value={money(tax)} />}
        <Row label="Total" value={money(subtotal + tax)} bold />
      </View>
      <Text style={styles.note}>
        Delivered to {reservation.suiteNumber || 'your room'}. The total is added to your room bill, which you settle at check-out.
      </Text>
    </>
  );

  const renderOrders = () => {
    if (!hasActiveRoom) {
      return (
        <View style={styles.centerBox}>
          <Text style={styles.emptyText}>Your orders appear here once you’re checked in.</Text>
        </View>
      );
    }
    if (!orders.length) {
      return (
        <View style={styles.centerBox}>
          <Ionicons name="receipt-outline" size={28} color={ui.faint} />
          <Text style={styles.emptyText}>No orders yet during this stay.</Text>
        </View>
      );
    }
    return orders.map((o) => {
      const active = ACTIVE_STATUSES.includes(o.status);
      const voided = o.status === 'voided';
      return (
        <View key={o.id} style={styles.orderCard}>
          <View style={styles.orderHead}>
            <Text style={styles.orderTime}>
              {new Date(o.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} · {o.orderNumber}
            </Text>
            <View style={[styles.statusPill, active ? styles.pillActive : voided ? styles.pillVoid : styles.pillDone]}>
              <Text style={[styles.statusText, active ? styles.statusTextActive : voided ? styles.statusTextVoid : styles.statusTextDone]}>
                {o.statusLabel}
              </Text>
            </View>
          </View>
          {active && <Progress status={o.status} />}
          <Text style={styles.orderItems}>{o.items.map((i) => `${i.quantity}× ${i.name}`).join(', ')}</Text>
          <View style={styles.orderFoot}>
            <Text style={[styles.orderTotal, voided && styles.struck]}>{money(o.total)}</Text>
            <Text style={styles.orderBill}>{voided ? 'Removed from bill' : 'On your room bill'}</Text>
          </View>
          {o.canCancel && (
            <TouchableOpacity style={styles.cancelBtn} onPress={() => cancelOrder(o)} disabled={cancellingId === o.id} accessibilityRole="button">
              {cancellingId === o.id ? <ActivityIndicator size="small" color={ui.red} /> : <Text style={styles.cancelText}>Cancel order</Text>}
            </TouchableOpacity>
          )}
        </View>
      );
    });
  };

  /* ---------- layout ---------- */

  const tabs: { key: Tab; label: string; icon: React.ComponentProps<typeof Ionicons>['name'] }[] = [
    { key: 'food', label: 'Food', icon: 'restaurant-outline' },
    { key: 'drinks', label: 'Drinks', icon: 'wine-outline' },
    { key: 'orders', label: activeOrders ? `My orders (${activeOrders})` : 'My orders', icon: 'receipt-outline' },
  ];

  const showTrayBar = tab !== 'orders' && step === 'menu' && count > 0;

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.backdrop} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <TouchableOpacity style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close" />
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
          <View style={styles.handle} />
          <View style={styles.headerRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.overline}>IN-ROOM DINING</Text>
              <Text style={styles.title}>{step === 'tray' ? 'Your tray' : menu?.kitchen.name || 'Room service'}</Text>
              {menu?.kitchen.openingHours && step === 'menu' ? <Text style={styles.hours}>{menu.kitchen.openingHours}</Text> : null}
            </View>
            <TouchableOpacity style={styles.closeBtn} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close dining" hitSlop={8}>
              <Ionicons name="close" size={20} color={ui.navy} />
            </TouchableOpacity>
          </View>

          {step === 'menu' && (
            <View style={styles.tabs}>
              {tabs.map((t) => {
                const active = tab === t.key;
                return (
                  <TouchableOpacity
                    key={t.key}
                    style={[styles.tab, active && styles.tabActive]}
                    onPress={() => switchTab(t.key)}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: active }}
                  >
                    <Ionicons name={t.icon} size={15} color={active ? ui.navy : ui.muted} />
                    <Text style={[styles.tabText, active && styles.tabTextActive]} numberOfLines={1}>
                      {t.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}

          {!hasActiveRoom && tab !== 'orders' && (
            <View style={styles.banner}>
              <Ionicons name="information-circle-outline" size={16} color={ui.navy} />
              <Text style={styles.bannerText}>You can order once you’re checked in to your room.</Text>
            </View>
          )}

          <ScrollView style={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            {tab === 'orders' ? renderOrders() : step === 'tray' ? renderTray() : renderMenu()}
          </ScrollView>

          {showTrayBar && (
            <TouchableOpacity style={styles.primaryBtn} onPress={() => setStep('tray')} accessibilityRole="button">
              <View style={styles.countBubble}>
                <Text style={styles.countText}>{count}</Text>
              </View>
              <Text style={styles.primaryText}>View tray</Text>
              <Text style={styles.primaryAmount}>{money(subtotal + tax)}</Text>
            </TouchableOpacity>
          )}
          {step === 'tray' && tab !== 'orders' && (
            <TouchableOpacity
              style={[styles.primaryBtn, (sending || !lines.length || !hasActiveRoom) && styles.disabled]}
              onPress={placeOrder}
              disabled={sending || !lines.length || !hasActiveRoom}
              accessibilityRole="button"
            >
              {sending ? (
                <ActivityIndicator color={ui.navy} />
              ) : (
                <>
                  <Ionicons name="restaurant-outline" size={18} color={ui.navy} style={{ marginRight: 8 }} />
                  <Text style={styles.primaryText}>Place order · {money(subtotal + tax)}</Text>
                </>
              )}
            </TouchableOpacity>
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const Stepper: React.FC<{ qty: number; name: string; onMinus: () => void; onPlus: () => void }> = ({ qty, name, onMinus, onPlus }) => (
  <View style={styles.stepper}>
    <TouchableOpacity style={styles.stepBtn} onPress={onMinus} accessibilityRole="button" accessibilityLabel={`One less ${name}`} hitSlop={6}>
      <Ionicons name={qty === 1 ? 'trash-outline' : 'remove'} size={16} color={ui.navy} />
    </TouchableOpacity>
    <Text style={styles.stepQty}>{qty}</Text>
    <TouchableOpacity style={styles.stepBtn} onPress={onPlus} accessibilityRole="button" accessibilityLabel={`One more ${name}`} hitSlop={6}>
      <Ionicons name="add" size={16} color={ui.navy} />
    </TouchableOpacity>
  </View>
);

const Row: React.FC<{ label: string; value: string; bold?: boolean }> = ({ label, value, bold }) => (
  <View style={styles.totalRow}>
    <Text style={[styles.totalLabel, bold && styles.totalBold]}>{label}</Text>
    <Text style={[styles.totalValue, bold && styles.totalBold]}>{value}</Text>
  </View>
);

const STEPS = ['sent_to_kitchen', 'preparing', 'on_the_way', 'served'];
const Progress: React.FC<{ status: string }> = ({ status }) => {
  const at = STEPS.indexOf(status);
  return (
    <View style={styles.progress}>
      {STEPS.map((s, i) => (
        <View key={s} style={[styles.progressBar, i <= at && styles.progressOn]} />
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(11,31,58,0.45)' },
  sheet: {
    backgroundColor: ui.canvas,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 10,
    height: '92%',
  },
  handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: '#CBD5E1', marginBottom: 12 },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12 },
  overline: { color: ui.muted, fontSize: 11, fontWeight: '700', letterSpacing: 1.1 },
  title: { color: ui.navy, fontSize: 22, fontWeight: '800', marginTop: 2 },
  hours: { color: ui.muted, fontSize: 12, marginTop: 2 },
  closeBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: ui.card,
    borderWidth: 1,
    borderColor: ui.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabs: { flexDirection: 'row', backgroundColor: ui.card, borderRadius: 14, padding: 4, borderWidth: 1, borderColor: ui.line, marginBottom: 10 },
  tab: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, paddingVertical: 10, borderRadius: 10 },
  tabActive: { backgroundColor: ui.gold },
  tabText: { color: ui.muted, fontSize: 13, fontWeight: '600' },
  tabTextActive: { color: ui.navy, fontWeight: '700' },
  banner: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: ui.goldSoft, borderRadius: 12, padding: 10, marginBottom: 8 },
  bannerText: { color: ui.navy, fontSize: 12, flex: 1 },
  scroll: { flex: 1 },
  catRow: { gap: 8, paddingBottom: 10 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: 9999, backgroundColor: ui.card, borderWidth: 1, borderColor: ui.line },
  chipActive: { backgroundColor: ui.navy, borderColor: ui.navy },
  chipText: { color: ui.text, fontSize: 13, fontWeight: '600' },
  chipTextActive: { color: ui.gold },
  itemCard: { flexDirection: 'row', backgroundColor: ui.card, borderRadius: 16, borderWidth: 1, borderColor: ui.line, padding: 10, marginBottom: 10, gap: 12 },
  itemImage: { width: 76, height: 76, borderRadius: 12, backgroundColor: '#EEF1F5' },
  itemImageEmpty: { alignItems: 'center', justifyContent: 'center' },
  itemBody: { flex: 1, justifyContent: 'space-between' },
  itemName: { color: ui.navy, fontSize: 15, fontWeight: '700' },
  itemDesc: { color: ui.muted, fontSize: 12, lineHeight: 16, marginTop: 2 },
  itemFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 },
  itemPrice: { color: ui.navy, fontSize: 15, fontWeight: '800' },
  addBtn: { flexDirection: 'row', alignItems: 'center', gap: 2, backgroundColor: ui.gold, borderRadius: 9999, paddingHorizontal: 14, paddingVertical: 8, minHeight: 36 },
  addText: { color: ui.navy, fontWeight: '700', fontSize: 13 },
  disabled: { opacity: 0.45 },
  stepper: { flexDirection: 'row', alignItems: 'center', backgroundColor: ui.goldSoft, borderRadius: 9999, padding: 3 },
  stepBtn: { width: 32, height: 32, borderRadius: 16, backgroundColor: ui.card, alignItems: 'center', justifyContent: 'center' },
  stepQty: { minWidth: 28, textAlign: 'center', color: ui.navy, fontWeight: '800', fontSize: 15 },
  centerBox: { alignItems: 'center', justifyContent: 'center', paddingVertical: 48, gap: 10 },
  emptyText: { color: ui.muted, fontSize: 14, textAlign: 'center', paddingHorizontal: 20 },
  retryBtn: { borderWidth: 1, borderColor: ui.line, borderRadius: 9999, paddingHorizontal: 16, paddingVertical: 8, backgroundColor: ui.card },
  retryText: { color: ui.navy, fontWeight: '700' },
  backRow: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 6, marginBottom: 6 },
  backText: { color: ui.navy, fontWeight: '700' },
  trayLine: { flexDirection: 'row', alignItems: 'center', backgroundColor: ui.card, borderRadius: 14, borderWidth: 1, borderColor: ui.line, padding: 12, marginBottom: 8, gap: 10 },
  label: { color: ui.navy, fontSize: 13, fontWeight: '700', marginTop: 14, marginBottom: 8 },
  input: {
    minHeight: 72,
    backgroundColor: ui.card,
    borderWidth: 1,
    borderColor: ui.line,
    borderRadius: 14,
    padding: 12,
    fontSize: 14,
    color: ui.navy,
  },
  totals: { backgroundColor: ui.card, borderRadius: 14, borderWidth: 1, borderColor: ui.line, padding: 14, marginTop: 14, gap: 6 },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between' },
  totalLabel: { color: ui.muted, fontSize: 14 },
  totalValue: { color: ui.navy, fontSize: 14 },
  totalBold: { color: ui.navy, fontWeight: '800', fontSize: 16 },
  note: { color: ui.muted, fontSize: 12, lineHeight: 17, marginTop: 12, marginBottom: 14 },
  primaryBtn: {
    backgroundColor: ui.gold,
    borderRadius: 14,
    paddingVertical: 15,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 10,
  },
  primaryText: { color: ui.navy, fontSize: 15, fontWeight: '700' },
  primaryAmount: { color: ui.navy, fontSize: 15, fontWeight: '800', marginLeft: 'auto' },
  countBubble: { backgroundColor: ui.navy, borderRadius: 9999, minWidth: 26, height: 26, alignItems: 'center', justifyContent: 'center', marginRight: 10, paddingHorizontal: 6 },
  countText: { color: ui.gold, fontWeight: '800', fontSize: 13 },
  orderCard: { backgroundColor: ui.card, borderRadius: 16, borderWidth: 1, borderColor: ui.line, padding: 14, marginBottom: 10 },
  orderHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  orderTime: { color: ui.muted, fontSize: 12, fontWeight: '600' },
  statusPill: { borderRadius: 9999, paddingHorizontal: 10, paddingVertical: 4 },
  pillActive: { backgroundColor: ui.goldSoft },
  pillDone: { backgroundColor: ui.greenSoft },
  pillVoid: { backgroundColor: ui.redSoft },
  statusText: { fontSize: 12, fontWeight: '700' },
  statusTextActive: { color: ui.navy },
  statusTextDone: { color: ui.green },
  statusTextVoid: { color: ui.red },
  progress: { flexDirection: 'row', gap: 4, marginTop: 10 },
  progressBar: { flex: 1, height: 4, borderRadius: 2, backgroundColor: ui.line },
  progressOn: { backgroundColor: ui.gold },
  orderItems: { color: ui.navy, fontSize: 14, marginTop: 10, lineHeight: 20 },
  orderFoot: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 },
  orderTotal: { color: ui.navy, fontWeight: '800', fontSize: 15 },
  orderBill: { color: ui.muted, fontSize: 12 },
  struck: { textDecorationLine: 'line-through', color: ui.faint },
  cancelBtn: { marginTop: 10, alignSelf: 'flex-start', paddingVertical: 6 },
  cancelText: { color: ui.red, fontWeight: '700', fontSize: 13 },
});
