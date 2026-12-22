import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  TextInput,
  ScrollView,
  Image,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import * as Clipboard from 'expo-clipboard';
import * as WebBrowser from 'expo-web-browser';
import * as Linking from 'expo-linking';
import { useGuestStay } from '../context/GuestStayContext';
import { guestApi, HotelSummary, SuiteCatalogItem, BookingConfirmation, PaymentProviderOption, IdDocumentType } from '../services/guestApi';
import { IdDocumentPicker } from './IdDocumentPicker';

import { shadows } from '../theme/shadows';

type PaymentMethod = PaymentProviderOption['id'] | 'pay_at_hotel';

interface BookStayModalProps {
  visible: boolean;
  onClose: () => void;
  onBookingSuccess?: (booking: BookingConfirmation) => void;
}

export const BookStayModal: React.FC<BookStayModalProps> = ({
  visible,
  onClose,
  onBookingSuccess,
}) => {
  const { showToast, linkBooking, loginWithSession, refreshStayData, isAuthenticated, account, uploadIdDocument } = useGuestStay();
  const [idType, setIdType] = useState<IdDocumentType>('national_id');
  const [idImage, setIdImage] = useState<string | null>(null);
  const [savingId, setSavingId] = useState(false);

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [hotels, setHotels] = useState<HotelSummary[]>([]);
  const [selectedHotelId, setSelectedHotelId] = useState<number | undefined>(undefined);
  const [catalog, setCatalog] = useState<SuiteCatalogItem[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(false);
  const [selectedSuite, setSelectedSuite] = useState<SuiteCatalogItem | null>(null);

  const [checkInOffsetDays] = useState(1);
  const [durationNights, setDurationNights] = useState(3);
  const [adults, setAdults] = useState(2);
  const [children, setChildren] = useState(0);

  const [phone, setPhone] = useState('');
  const [specialRequests, setSpecialRequests] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('pay_at_hotel');
  const [currency, setCurrency] = useState('NGN');
  // What the hotel has switched on in the admin (Payments page)
  const [providers, setProviders] = useState<PaymentProviderOption[]>([]);
  const [payAtHotelAllowed, setPayAtHotelAllowed] = useState(true);
  const paysOnline = paymentMethod !== 'pay_at_hotel';
  const [taxRate, setTaxRate] = useState(0.12);

  const [submitting, setSubmitting] = useState(false);
  const [confirmedBooking, setConfirmedBooking] = useState<BookingConfirmation | null>(null);
  const [linkingToApp, setLinkingToApp] = useState(false);
  // An online payment we're still waiting to hear back about
  const [pendingPaymentRef, setPendingPaymentRef] = useState<string | null>(null);
  const [checkingPayment, setCheckingPayment] = useState(false);

  const fmt = (amount: number) => {
    try {
      return new Intl.NumberFormat('en-NG', { style: 'currency', currency, maximumFractionDigits: 2 }).format(amount);
    } catch {
      return `${currency} ${amount.toLocaleString()}`;
    }
  };

  // Start fresh every time the sheet is closed
  const handleClose = () => {
    if (submitting || checkingPayment) return;
    setStep(1);
    setConfirmedBooking(null);
    setPendingPaymentRef(null);
    onClose();
  };

  const computeDates = () => {
    const today = new Date();
    const arr = new Date(today);
    arr.setDate(today.getDate() + checkInOffsetDays);
    const dep = new Date(arr);
    dep.setDate(arr.getDate() + durationNights);

    const toYMD = (d: Date) => d.toISOString().split('T')[0];
    const toFriendly = (d: Date) =>
      d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });

    return {
      arrivalYMD: toYMD(arr),
      departureYMD: toYMD(dep),
      arrivalFriendly: toFriendly(arr),
      departureFriendly: toFriendly(dep),
    };
  };

  const dates = computeDates();

  const loadCatalog = useCallback(async (hotelId?: number, arrival?: string, departure?: string) => {
    setLoadingCatalog(true);
    try {
      const res = await guestApi.getRoomCatalog(hotelId, arrival, departure);
      if (res.success && res.data?.catalog) {
        const items = res.data.catalog;
        setCatalog(items);
        if (res.data.currency) setCurrency(res.data.currency);
        if (typeof res.data.taxesPercent === 'number') setTaxRate(res.data.taxesPercent / 100);
        const options = res.data.paymentOptions || { providers: [], payAtHotel: true };
        setProviders(options.providers);
        setPayAtHotelAllowed(options.payAtHotel);
        // Default to the first online provider, else pay at hotel
        setPaymentMethod(options.providers[0]?.id || 'pay_at_hotel');
        setSelectedSuite((prev) => {
          if (prev && items.some((s) => s.id === prev.id)) return prev;
          return items[0] || null;
        });
      }
    } catch {
      showToast('Offline Mode', 'Unable to load available rooms right now.', 'info');
    } finally {
      setLoadingCatalog(false);
    }
  }, [showToast]);

  useEffect(() => {
    if (!visible) return;
    if (hotels.length === 0) {
      guestApi.getHotels().then((res) => {
        if (res.success && Array.isArray(res.data) && res.data.length > 0) {
          setHotels(res.data);
          setSelectedHotelId((prev) => prev ?? res.data![0].id);
        }
      }).catch(() => {});
    }
  }, [visible, hotels.length]);

  useEffect(() => {
    if (visible) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      loadCatalog(selectedHotelId, dates.arrivalYMD, dates.departureYMD);
    }
  }, [visible, selectedHotelId, dates.arrivalYMD, dates.departureYMD, loadCatalog]);

  const handleSelectSuite = (suite: SuiteCatalogItem) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setSelectedSuite(suite);
  };

  const handleConfirmBooking = async () => {
    if (!selectedSuite) return;
    if (!isAuthenticated) {
      showToast('Sign in to book', 'Create an account or sign in first.', 'info');
      return;
    }
    if (!account?.idOnFile) {
      showToast('ID needed', 'Add a photo of your ID above, then book.', 'alert');
      return;
    }

    setSubmitting(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});

    try {
      const payload = {
        hotelId: selectedHotelId,
        roomId: selectedSuite.roomId,
        roomType: selectedSuite.roomType,
        arrival: dates.arrivalYMD,
        departure: dates.departureYMD,
        adults,
        children,
        // Name and email come from the account on the server
        guest: { phone: phone.trim() || undefined },
        specialRequests: specialRequests.trim() || undefined,
        paymentMethod,
        returnUrl: paysOnline ? Linking.createURL('payment') : undefined,
      };

      const res = await guestApi.createBooking(payload);
      if (!res.success || !res.data) {
        showToast('Booking Failed', res.message || 'Unable to reserve this room. Please try again.', 'alert');
        return;
      }

      // Pay at hotel: the reservation is confirmed straight away.
      if (!res.data.paymentRequired) {
        finishBooking(res.data);
        return;
      }

      // Online: open the provider's secure checkout, then confirm with our server (never trust the redirect).
      const { reference, authorizationUrl } = res.data;
      if (!reference || !authorizationUrl) {
        showToast('Payment Error', 'Could not start the payment. Please try again.', 'alert');
        return;
      }
      setPendingPaymentRef(reference);
      const result = await WebBrowser.openAuthSessionAsync(authorizationUrl, payload.returnUrl);
      const cancelled = result.type === 'success' && result.url.includes('cancelled=1');
      if (cancelled) {
        setPendingPaymentRef(null);
        showToast('Payment Cancelled', 'Your booking was not made. You can try again.', 'info');
        return;
      }
      // Even if the browser was just closed, the guest may have paid — always check.
      await confirmPayment(reference, 5);
    } catch {
      showToast('Network Error', 'Could not reach the booking service.', 'alert');
    } finally {
      setSubmitting(false);
    }
  };

  const finishBooking = (booking: BookingConfirmation) => {
    setConfirmedBooking(booking);
    setPendingPaymentRef(null);
    setStep(4);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    refreshStayData().catch(() => {});
    if (onBookingSuccess) onBookingSuccess(booking);
  };

  /** Asks the server about the payment, retrying a few times while the provider is still confirming. */
  const confirmPayment = async (reference: string, attempts: number) => {
    setCheckingPayment(true);
    try {
      for (let i = 0; i < attempts; i++) {
        const res = await guestApi.verifyPayment(reference);
        const status = res.data?.status;
        if (res.success && status === 'paid' && res.data?.booking) {
          finishBooking(res.data.booking);
          return;
        }
        if (status === 'failed') {
          setPendingPaymentRef(null);
          showToast('Payment Not Completed', res.data?.message || 'No money was taken. You can try again.', 'alert');
          return;
        }
        if (status === 'refunded') {
          setPendingPaymentRef(null);
          showToast('Payment Refunded', res.data?.message || 'We could not complete the booking, so your payment is being refunded.', 'alert');
          return;
        }
        if (i < attempts - 1) await new Promise((r) => setTimeout(r, 2000));
      }
      showToast('Still Confirming', 'We haven’t received confirmation from the payment provider yet. Tap “Check payment” in a moment.', 'info');
    } finally {
      setCheckingPayment(false);
    }
  };

  const handleLinkNewBooking = async () => {
    if (!confirmedBooking) return;
    setLinkingToApp(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});

    try {
      if (confirmedBooking.token) {
        await loginWithSession(confirmedBooking.token);
        showToast('Room Access Granted', `Welcome to room ${confirmedBooking.roomNumber || ''}! Your digital key is ready.`, 'success');
        handleClose();
        return;
      }

      // Not checked in yet (pay at hotel). Signed-in guests can attach it to their account now.
      const res = await linkBooking({
        bookingCode: confirmedBooking.accessCode,
        reference: confirmedBooking.reference,
        lastName: confirmedBooking.guest.lastName,
      });
      if (!res.success) {
        showToast('Booking Saved', `We've emailed your access code to ${confirmedBooking.guest.email}. Use it to sign in when you arrive.`, 'info');
      }
      handleClose();
    } catch {
      handleClose();
    } finally {
      setLinkingToApp(false);
    }
  };

  const copyRefToClipboard = async (text: string) => {
    await Clipboard.setStringAsync(text);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    showToast('Copied', `Booking reference ${text} copied to clipboard`, 'info');
  };

  // Estimate only — the server computes the amount that is actually charged.
  const nightly = (s: SuiteCatalogItem | null) => (s ? s.price ?? s.basePrice : 0);
  const totalRoomCharge = nightly(selectedSuite) * durationNights;
  const taxesCharge = Math.round(totalRoomCharge * taxRate * 100) / 100;
  const grandTotal = Math.round((totalRoomCharge + taxesCharge) * 100) / 100;

  return (
    <Modal visible={visible} animationType="slide" transparent={true} onRequestClose={handleClose}>
      <KeyboardAvoidingView
        style={styles.modalOverlay}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.modalCard}>
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.headerTitleRow}>
              <View style={styles.headerIconBadge}>
                <Ionicons name="calendar" size={18} color="#C9A227" />
              </View>
              <View style={{ marginLeft: 10, flex: 1 }}>
                <Text style={styles.title}>Reserve a Suite</Text>
                <Text style={styles.subtitle}>Serene Luxury Stays & Suites</Text>
              </View>
            </View>

            <TouchableOpacity onPress={handleClose} style={styles.closeBtn} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
              <Ionicons name="close" size={20} color="#64748B" />
            </TouchableOpacity>
          </View>

          {/* Stepper Indicator */}
          {step < 4 && (
            <View style={styles.stepperContainer}>
              <View style={[styles.stepDot, step >= 1 && styles.stepDotActive]}>
                <Text style={[styles.stepDotText, step >= 1 && styles.stepDotTextActive]}>1</Text>
              </View>
              <View style={[styles.stepLine, step >= 2 && styles.stepLineActive]} />
              <View style={[styles.stepDot, step >= 2 && styles.stepDotActive]}>
                <Text style={[styles.stepDotText, step >= 2 && styles.stepDotTextActive]}>2</Text>
              </View>
              <View style={[styles.stepLine, step >= 3 && styles.stepLineActive]} />
              <View style={[styles.stepDot, step >= 3 && styles.stepDotActive]}>
                <Text style={[styles.stepDotText, step >= 3 && styles.stepDotTextActive]}>3</Text>
              </View>
            </View>
          )}

          <ScrollView style={styles.content} contentContainerStyle={{ paddingBottom: 32 }} showsVerticalScrollIndicator={false}>
            {/* STEP 1: DATES & GUESTS */}
            {step === 1 && (
              <View style={styles.stepSection}>
                <Text style={styles.sectionTitle}>Select Dates & Guests</Text>

                {hotels.length > 0 && (
                  <>
                    <Text style={styles.inputGroupLabel}>HOTEL PROPERTY</Text>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 14 }}>
                      <View style={styles.pillsRow}>
                        {hotels.map((h) => (
                          <TouchableOpacity
                            key={h.id}
                            style={[styles.quickDurationPill, selectedHotelId === h.id && styles.quickDurationPillActive]}
                            onPress={() => setSelectedHotelId(h.id)}
                          >
                            <Text style={[styles.quickDurationText, selectedHotelId === h.id && styles.quickDurationTextActive]}>
                              {h.name}
                            </Text>
                          </TouchableOpacity>
                        ))}
                      </View>
                    </ScrollView>
                  </>
                )}

                <View style={styles.dateRow}>
                  <View style={styles.dateBox}>
                    <Text style={styles.dateBoxLabel}>CHECK-IN</Text>
                    <Text style={styles.dateBoxValue}>{dates.arrivalFriendly}</Text>
                    <Text style={styles.dateBoxSub}>From 3:00 PM</Text>
                  </View>

                  <View style={styles.durationPill}>
                    <Text style={styles.durationPillText}>{durationNights} Nights</Text>
                    <Ionicons name="arrow-forward" size={12} color="#64748B" />
                  </View>

                  <View style={styles.dateBox}>
                    <Text style={styles.dateBoxLabel}>CHECK-OUT</Text>
                    <Text style={styles.dateBoxValue}>{dates.departureFriendly}</Text>
                    <Text style={styles.dateBoxSub}>Until 12:00 PM</Text>
                  </View>
                </View>

                <Text style={styles.inputGroupLabel}>STAY DURATION</Text>
                <View style={styles.pillsRow}>
                  {[1, 2, 3, 5, 7].map((n) => (
                    <TouchableOpacity
                      key={n}
                      style={[styles.quickDurationPill, durationNights === n && styles.quickDurationPillActive]}
                      onPress={() => {
                        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
                        setDurationNights(n);
                      }}
                      activeOpacity={0.7}
                    >
                      <Text
                        style={[
                          styles.quickDurationText,
                          durationNights === n && styles.quickDurationTextActive,
                        ]}
                      >
                        {n === 1 ? '1 Night' : `${n} Nights`}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <Text style={[styles.inputGroupLabel, { marginTop: 18 }]}>OCCUPANCY</Text>
                <View style={styles.stepperRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.stepperLabel}>Adults</Text>
                    <Text style={styles.stepperSub}>Ages 13 and above</Text>
                  </View>
                  <View style={styles.stepperControls}>
                    <TouchableOpacity
                      style={[styles.stepperBtn, adults <= 1 && styles.stepperBtnDisabled]}
                      onPress={() => adults > 1 && setAdults(adults - 1)}
                      disabled={adults <= 1}
                    >
                      <Ionicons name="remove" size={16} color={adults <= 1 ? '#CBD5E1' : '#0F172A'} />
                    </TouchableOpacity>
                    <Text style={styles.stepperValue}>{adults}</Text>
                    <TouchableOpacity
                      style={[styles.stepperBtn, adults >= 6 && styles.stepperBtnDisabled]}
                      onPress={() => adults < 6 && setAdults(adults + 1)}
                      disabled={adults >= 6}
                    >
                      <Ionicons name="add" size={16} color={adults >= 6 ? '#CBD5E1' : '#0F172A'} />
                    </TouchableOpacity>
                  </View>
                </View>

                <View style={[styles.stepperRow, { marginTop: 12 }]}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.stepperLabel}>Children</Text>
                    <Text style={styles.stepperSub}>Ages 0 to 12</Text>
                  </View>
                  <View style={styles.stepperControls}>
                    <TouchableOpacity
                      style={[styles.stepperBtn, children <= 0 && styles.stepperBtnDisabled]}
                      onPress={() => children > 0 && setChildren(children - 1)}
                      disabled={children <= 0}
                    >
                      <Ionicons name="remove" size={16} color={children <= 0 ? '#CBD5E1' : '#0F172A'} />
                    </TouchableOpacity>
                    <Text style={styles.stepperValue}>{children}</Text>
                    <TouchableOpacity
                      style={[styles.stepperBtn, children >= 4 && styles.stepperBtnDisabled]}
                      onPress={() => children < 4 && setChildren(children + 1)}
                      disabled={children >= 4}
                    >
                      <Ionicons name="add" size={16} color={children >= 4 ? '#CBD5E1' : '#0F172A'} />
                    </TouchableOpacity>
                  </View>
                </View>

                <TouchableOpacity
                  style={styles.primaryActionButton}
                  onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
                    setStep(2);
                  }}
                  activeOpacity={0.88}
                >
                  <Text style={styles.primaryActionText}>Browse Luxury Suites</Text>
                  <Ionicons name="arrow-forward" size={16} color="#0F172A" style={{ marginLeft: 6 }} />
                </TouchableOpacity>
              </View>
            )}

            {/* STEP 2: SUITE SELECTION */}
            {step === 2 && (
              <View style={styles.stepSection}>
                <Text style={styles.sectionTitle}>
                  Choose Your Room {!loadingCatalog ? `(${catalog.length} available)` : ''}
                </Text>
                <Text style={styles.sectionSubtitle}>
                  {durationNights} nights ({dates.arrivalFriendly} – {dates.departureFriendly}) for {adults} adults
                </Text>

                {loadingCatalog ? (
                  <View style={{ paddingVertical: 40, alignItems: 'center' }}>
                    <ActivityIndicator size="small" color="#C9A227" />
                    <Text style={{ marginTop: 12, color: '#64748B', fontSize: 13 }}>Loading available rooms...</Text>
                  </View>
                ) : catalog.length === 0 ? (
                  <View style={{ paddingVertical: 36, alignItems: 'center' }}>
                    <Ionicons name="bed-outline" size={32} color="#94A3B8" />
                    <Text style={{ marginTop: 10, color: '#475569', fontSize: 14, fontWeight: '600' }}>
                      No available rooms for these dates
                    </Text>
                    <Text style={{ marginTop: 4, color: '#94A3B8', fontSize: 12, textAlign: 'center' }}>
                      Try selecting different dates or another property.
                    </Text>
                  </View>
                ) : (
                  <View style={{ marginTop: 12 }}>
                    {catalog.map((suite) => {
                      const isSelected = selectedSuite?.id === suite.id;
                      const calculatedTotal = nightly(suite) * durationNights;

                      return (
                        <TouchableOpacity
                          key={suite.id}
                          style={[styles.suiteCard, isSelected && styles.suiteCardSelected]}
                          onPress={() => handleSelectSuite(suite)}
                          activeOpacity={0.85}
                        >
                          <Image source={{ uri: suite.imageUrl }} style={styles.suiteImage} />

                          {suite.badge && (
                            <View style={styles.suiteBadge}>
                              <Text style={styles.suiteBadgeText}>{suite.badge}</Text>
                            </View>
                          )}

                          <View style={styles.suiteCardBody}>
                            <View style={styles.suiteHeaderRow}>
                              <View style={{ flex: 1 }}>
                                <Text style={styles.suiteName}>{suite.name}</Text>
                                <Text style={styles.suiteTagline}>{suite.tagline}</Text>
                              </View>
                              <View style={{ alignItems: 'flex-end' }}>
                                {suite.discountPercent ? (
                                  <View style={styles.discountPill}>
                                    <Text style={styles.discountPillText}>{suite.discountPercent}% off</Text>
                                  </View>
                                ) : null}
                                <Text style={styles.suitePrice}>{fmt(nightly(suite))}</Text>
                                {suite.discountPercent ? (
                                  <Text style={styles.oldPrice}>{fmt(suite.basePrice)}</Text>
                                ) : null}
                                <Text style={styles.suitePriceSub}>/ night</Text>
                              </View>
                            </View>

                            <View style={styles.suiteSpecsRow}>
                              <View style={styles.specItem}>
                                <Ionicons name="bed-outline" size={13} color="#64748B" />
                                <Text style={styles.specText}>{suite.bedType}</Text>
                              </View>
                              <View style={styles.specItem}>
                                <Ionicons name="resize-outline" size={13} color="#64748B" />
                                <Text style={styles.specText}>{suite.sizeM2} m²</Text>
                              </View>
                              <View style={styles.specItem}>
                                <Ionicons name="eye-outline" size={13} color="#64748B" />
                                <Text style={styles.specText}>{suite.view}</Text>
                              </View>
                            </View>

                            <View style={styles.amenitiesTagsRow}>
                              {suite.features.slice(0, 3).map((feat, fIdx) => (
                                <View key={fIdx} style={styles.amenityPill}>
                                  <Ionicons name="checkmark-circle" size={11} color="#C9A227" style={{ marginRight: 4 }} />
                                  <Text style={styles.amenityPillText} numberOfLines={1}>
                                    {feat}
                                  </Text>
                                </View>
                              ))}
                            </View>

                            <View style={styles.suiteCardFooter}>
                              <Text style={styles.totalEstimateText}>
                                Total for {durationNights} nights: <Text style={{ fontWeight: '700', color: '#0F172A' }}>{fmt(calculatedTotal)}</Text>
                              </Text>

                              <View style={[styles.selectIndicator, isSelected && styles.selectIndicatorActive]}>
                                <Ionicons
                                  name={isSelected ? 'checkmark' : 'chevron-forward'}
                                  size={14}
                                  color={isSelected ? '#0F172A' : '#94A3B8'}
                                />
                              </View>
                            </View>
                          </View>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                )}

                <View style={styles.stepperNavRow}>
                  <TouchableOpacity
                    style={styles.backButton}
                    onPress={() => setStep(1)}
                    activeOpacity={0.7}
                  >
                    <Ionicons name="arrow-back" size={16} color="#64748B" />
                    <Text style={styles.backButtonText}>Dates</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.primaryActionButton, { flex: 1, marginLeft: 12 }]}
                    onPress={() => {
                      if (!selectedSuite) {
                        showToast('Choose Suite', 'Please select a suite to continue.', 'alert');
                        return;
                      }
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
                      setStep(3);
                    }}
                    activeOpacity={0.88}
                  >
                    <Text style={styles.primaryActionText}>Guest & Payment</Text>
                    <Ionicons name="arrow-forward" size={16} color="#0F172A" style={{ marginLeft: 6 }} />
                  </TouchableOpacity>
                </View>
              </View>
            )}
            {/* STEP 3: GUEST DETAILS & PAYMENT */}
            {step === 3 && (
              <View style={styles.stepSection}>
                <Text style={styles.sectionTitle}>Guest Details & Payment</Text>
                <Text style={styles.sectionSubtitle}>
                  Securing {selectedSuite?.name} ({dates.arrivalFriendly} – {dates.departureFriendly})
                </Text>

                {/* Who is booking: the signed-in, onboarded account */}
                {!isAuthenticated ? (
                  <View style={styles.gateCard}>
                    <Ionicons name="person-circle-outline" size={28} color="#0F172A" />
                    <Text style={styles.gateTitle}>Sign in to book</Text>
                    <Text style={styles.gateBody}>
                      Create an account or sign in first. We ask for your ID once, then you can book any time.
                    </Text>
                    <TouchableOpacity style={styles.gateBtn} onPress={handleClose} accessibilityRole="button">
                      <Text style={styles.gateBtnText}>Sign in or create account</Text>
                    </TouchableOpacity>
                  </View>
                ) : !account?.idOnFile ? (
                  <View style={styles.gateCard}>
                    <Text style={styles.gateTitle}>Add your ID to book</Text>
                    <Text style={[styles.gateBody, { marginBottom: 14 }]}>
                      We need a photo of your ID once. Only hotel staff can see it.
                    </Text>
                    <IdDocumentPicker idType={idType} onChangeType={setIdType} imageUri={idImage} onChangeImage={setIdImage} />
                    <TouchableOpacity
                      style={[styles.gateBtn, (!idImage || savingId) && { opacity: 0.5 }]}
                      disabled={!idImage || savingId}
                      onPress={async () => {
                        if (!idImage) return;
                        setSavingId(true);
                        try {
                          if (await uploadIdDocument({ idType, idImageUri: idImage })) setIdImage(null);
                        } finally {
                          setSavingId(false);
                        }
                      }}
                      accessibilityRole="button"
                    >
                      {savingId ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.gateBtnText}>Save ID</Text>}
                    </TouchableOpacity>
                  </View>
                ) : (
                  <View style={styles.bookingAsRow}>
                    <Ionicons name="checkmark-circle" size={18} color="#16A34A" />
                    <Text style={styles.bookingAsText} numberOfLines={1}>
                      Booking as {account.firstName} {account.lastName} · {account.email}
                    </Text>
                  </View>
                )}

                <View style={{ marginTop: 12 }}>
                  <Text style={styles.inputLabel}>PHONE NUMBER (SMS ARRIVAL PASS)</Text>
                  <TextInput
                    style={styles.textInput}
                    placeholder="+1 (555) 019-2834"
                    placeholderTextColor="#94A3B8"
                    keyboardType="phone-pad"
                    value={phone}
                    onChangeText={setPhone}
                  />
                </View>

                <View style={{ marginTop: 12 }}>
                  <Text style={styles.inputLabel}>SPECIAL REQUESTS (OPTIONAL)</Text>
                  <TextInput
                    style={[styles.textInput, { height: 60, textAlignVertical: 'top' }]}
                    placeholder="High floor, extra hypoallergenic pillows, late check-in..."
                    placeholderTextColor="#94A3B8"
                    multiline
                    numberOfLines={2}
                    value={specialRequests}
                    onChangeText={setSpecialRequests}
                  />
                </View>

                <Text style={[styles.inputGroupLabel, { marginTop: 20 }]}>PAYMENT METHOD</Text>
                <View style={styles.paymentMethodList}>
                  {providers.map((p) => {
                    const active = paymentMethod === p.id;
                    return (
                      <TouchableOpacity
                        key={p.id}
                        style={[styles.paymentMethodCard, active && styles.paymentMethodCardActive]}
                        onPress={() => setPaymentMethod(p.id)}
                        activeOpacity={0.7}
                        accessibilityRole="radio"
                        accessibilityState={{ selected: active }}
                      >
                        <Ionicons name="card-outline" size={20} color={active ? '#C9A227' : '#64748B'} />
                        <View style={{ flex: 1, marginLeft: 12 }}>
                          <Text style={styles.paymentMethodTitle}>
                            Pay now{providers.length > 1 ? ` with ${p.label}` : ''}
                          </Text>
                          <Text style={styles.paymentMethodSub}>
                            {p.description} · secured by {p.label} · get your key instantly
                          </Text>
                        </View>
                        <Ionicons
                          name={active ? 'radio-button-on' : 'radio-button-off'}
                          size={18}
                          color={active ? '#C9A227' : '#CBD5E1'}
                        />
                      </TouchableOpacity>
                    );
                  })}

                  {providers.length === 0 && !payAtHotelAllowed && (
                    <Text style={styles.paymentMethodSub}>
                      Booking in the app isn’t available right now. Please contact the hotel.
                    </Text>
                  )}

                  {payAtHotelAllowed && (
                  <TouchableOpacity
                    style={[styles.paymentMethodCard, paymentMethod === 'pay_at_hotel' && styles.paymentMethodCardActive]}
                    onPress={() => setPaymentMethod('pay_at_hotel')}
                    activeOpacity={0.7}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: paymentMethod === 'pay_at_hotel' }}
                  >
                    <Ionicons
                      name="business-outline"
                      size={20}
                      color={paymentMethod === 'pay_at_hotel' ? '#C9A227' : '#64748B'}
                    />
                    <View style={{ flex: 1, marginLeft: 12 }}>
                      <Text style={styles.paymentMethodTitle}>Pay at the hotel</Text>
                      <Text style={styles.paymentMethodSub}>Reserve now, pay at the front desk when you arrive</Text>
                    </View>
                    <Ionicons
                      name={paymentMethod === 'pay_at_hotel' ? 'radio-button-on' : 'radio-button-off'}
                      size={18}
                      color={paymentMethod === 'pay_at_hotel' ? '#C9A227' : '#CBD5E1'}
                    />
                  </TouchableOpacity>
                  )}
                </View>

                <View style={styles.priceBreakdownCard}>
                  <View style={styles.priceRow}>
                    <Text style={styles.priceLabel}>
                      {fmt(nightly(selectedSuite))} × {durationNights} nights{selectedSuite?.discountPercent ? ` (${selectedSuite.discountPercent}% off)` : ''}
                    </Text>
                    <Text style={styles.priceValue}>{fmt(totalRoomCharge)}</Text>
                  </View>
                  <View style={styles.priceRow}>
                    <Text style={styles.priceLabel}>Taxes ({Math.round(taxRate * 100)}%)</Text>
                    <Text style={styles.priceValue}>{fmt(taxesCharge)}</Text>
                  </View>
                  <View style={[styles.priceRow, styles.priceRowTotal]}>
                    <Text style={styles.totalLabel}>{paysOnline ? 'Total to pay now' : 'Total due at hotel'}</Text>
                    <Text style={styles.totalValue}>{fmt(grandTotal)}</Text>
                  </View>
                </View>

                {pendingPaymentRef && (
                  <TouchableOpacity
                    style={[styles.paymentMethodCard, { marginTop: 14, justifyContent: 'center' }]}
                    onPress={() => confirmPayment(pendingPaymentRef, 3)}
                    disabled={checkingPayment}
                    accessibilityRole="button"
                  >
                    {checkingPayment ? (
                      <ActivityIndicator size="small" color="#0F172A" />
                    ) : (
                      <>
                        <Ionicons name="refresh" size={18} color="#0F172A" />
                        <Text style={[styles.paymentMethodTitle, { marginLeft: 8 }]}>Already paid? Check payment</Text>
                      </>
                    )}
                  </TouchableOpacity>
                )}

                <View style={styles.stepperNavRow}>
                  <TouchableOpacity
                    style={styles.backButton}
                    onPress={() => setStep(2)}
                    activeOpacity={0.7}
                  >
                    <Ionicons name="arrow-back" size={16} color="#64748B" />
                    <Text style={styles.backButtonText}>Suites</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.primaryActionButton, { flex: 1, marginLeft: 12 }]}
                    onPress={handleConfirmBooking}
                    disabled={submitting || checkingPayment}
                    activeOpacity={0.88}
                  >
                    {submitting || checkingPayment ? (
                      <ActivityIndicator size="small" color="#0F172A" />
                    ) : (
                      <>
                        <Ionicons name="lock-closed" size={15} color="#0F172A" style={{ marginRight: 6 }} />
                        <Text style={styles.primaryActionText}>
                          {paysOnline ? `Pay ${fmt(grandTotal)}` : 'Reserve now'}
                        </Text>
                      </>
                    )}
                  </TouchableOpacity>
                </View>
              </View>
            )}

            {/* STEP 4: CONFIRMED RECEIPT */}
            {step === 4 && confirmedBooking && (
              <View style={styles.confirmationSection}>
                <View style={[styles.successIconBadge, confirmedBooking.accessGranted && { backgroundColor: '#DCFCE7', borderColor: '#22C55E' }]}>
                  <Ionicons
                    name={confirmedBooking.accessGranted ? 'key' : 'checkmark-sharp'}
                    size={32}
                    color={confirmedBooking.accessGranted ? '#15803D' : '#0F172A'}
                  />
                </View>

                <Text style={styles.confirmHeader}>
                  {confirmedBooking.accessGranted ? 'Payment received — your room is ready' : 'Reservation confirmed'}
                </Text>
                <Text style={styles.confirmSub}>
                  {confirmedBooking.accessGranted && confirmedBooking.roomNumber
                    ? `Suite ${confirmedBooking.roomNumber} (Floor ${confirmedBooking.floor || 1}) has been allocated and your digital key is activated.`
                    : 'Your suite has been secured at Serene Hospitality & SmartStay.'}
                </Text>

                <View style={styles.voucherCard}>
                  <View style={styles.voucherHeader}>
                    <Text style={styles.voucherHotelBrand}>SMARTSTAY LUXURY RESORT</Text>
                    <View style={[styles.confirmedStatusPill, confirmedBooking.accessGranted && { backgroundColor: '#DCFCE7' }]}>
                      <Text style={[styles.confirmedStatusText, confirmedBooking.accessGranted && { color: '#15803D' }]}>
                        {confirmedBooking.accessGranted ? 'ROOM ASSIGNED & READY' : 'CONFIRMED'}
                      </Text>
                    </View>
                  </View>

                  {confirmedBooking.roomNumber && (
                    <View style={{ backgroundColor: '#F0FDF4', borderRadius: 14, padding: 12, marginBottom: 12, borderWidth: 1, borderColor: '#BBF7D0', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                      <View>
                        <Text style={{ fontSize: 10, fontWeight: '700', color: '#166534', letterSpacing: 0.5 }}>ASSIGNED SUITE</Text>
                        <Text style={{ fontSize: 18, fontWeight: '800', color: '#14532D', marginTop: 2 }}>Suite {confirmedBooking.roomNumber}</Text>
                      </View>
                      <View style={{ backgroundColor: '#15803D', borderRadius: 20, paddingHorizontal: 10, paddingVertical: 4 }}>
                        <Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '700' }}>Floor {confirmedBooking.floor || 1}</Text>
                      </View>
                    </View>
                  )}

                  <View style={styles.voucherDetailsGrid}>
                    <View style={styles.voucherItem}>
                      <Text style={styles.voucherItemLabel}>BOOKING REFERENCE</Text>
                      <TouchableOpacity
                        style={styles.copyableRow}
                        onPress={() => copyRefToClipboard(confirmedBooking.reference)}
                      >
                        <Text style={styles.voucherItemValueBold}>{confirmedBooking.reference}</Text>
                        <Ionicons name="copy-outline" size={14} color="#C9A227" style={{ marginLeft: 6 }} />
                      </TouchableOpacity>
                    </View>

                    <View style={styles.voucherItem}>
                      <Text style={styles.voucherItemLabel}>DIGITAL ACCESS CODE</Text>
                      <Text style={styles.voucherItemValueCode}>{confirmedBooking.accessCode}</Text>
                    </View>
                  </View>

                  <View style={styles.voucherDivider} />

                  <View style={styles.voucherDetailsGrid}>
                    <View style={styles.voucherItem}>
                      <Text style={styles.voucherItemLabel}>SUITE TYPE</Text>
                      <Text style={styles.voucherItemValue}>{confirmedBooking.suiteName}</Text>
                    </View>
                    <View style={styles.voucherItem}>
                      <Text style={styles.voucherItemLabel}>
                        {confirmedBooking.paymentStatus === 'paid' ? 'TOTAL PAID' : 'DUE AT HOTEL'}
                      </Text>
                      <Text
                        style={[
                          styles.voucherItemValue,
                          { fontWeight: '700', color: confirmedBooking.paymentStatus === 'paid' ? '#15803D' : '#B45309' },
                        ]}
                      >
                        {new Intl.NumberFormat('en-NG', { style: 'currency', currency: confirmedBooking.currency || currency }).format(confirmedBooking.totalAmount)}
                        {confirmedBooking.paymentStatus === 'paid' && confirmedBooking.cardLast4 ? ` · card ••${confirmedBooking.cardLast4}` : ''}
                      </Text>
                    </View>
                  </View>

                  <View style={[styles.voucherDetailsGrid, { marginTop: 10 }]}>
                    <View style={styles.voucherItem}>
                      <Text style={styles.voucherItemLabel}>ARRIVAL</Text>
                      <Text style={styles.voucherItemValue}>{dates.arrivalFriendly}</Text>
                    </View>
                    <View style={styles.voucherItem}>
                      <Text style={styles.voucherItemLabel}>DEPARTURE</Text>
                      <Text style={styles.voucherItemValue}>{dates.departureFriendly}</Text>
                    </View>
                  </View>
                </View>

                <TouchableOpacity
                  style={[styles.primaryActionButton, { marginTop: 20, backgroundColor: '#FED255' }]}
                  onPress={handleLinkNewBooking}
                  disabled={linkingToApp}
                  activeOpacity={0.88}
                >
                  {linkingToApp ? (
                    <ActivityIndicator size="small" color="#0F172A" />
                  ) : (
                    <>
                      <Ionicons name="key" size={16} color="#0F172A" style={{ marginRight: 6 }} />
                      <Text style={styles.primaryActionText}>
                        {confirmedBooking.accessGranted ? `Enter Suite ${confirmedBooking.roomNumber || ''} & Unlock Door` : 'Link & Activate Digital Key'}
                      </Text>
                    </>
                  )}
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.secondaryDoneBtn}
                  onPress={handleClose}
                  activeOpacity={0.7}
                >
                  <Text style={styles.secondaryDoneText}>Done</Text>
                </TouchableOpacity>
              </View>
            )}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    maxHeight: '92%',
    overflow: 'hidden',
    ...shadows.floating,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  headerIconBadge: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#FEF9C3',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 17,
    fontWeight: '700',
    color: '#0F172A',
  },
  subtitle: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 1,
  },
  closeBtn: {
    padding: 6,
  },
  stepperContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    backgroundColor: '#F8FAFC',
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  stepDot: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepDotActive: {
    backgroundColor: '#FED255',
  },
  stepDotText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748B',
  },
  stepDotTextActive: {
    color: '#0F172A',
  },
  stepLine: {
    width: 40,
    height: 2,
    backgroundColor: '#E2E8F0',
    marginHorizontal: 6,
  },
  stepLineActive: {
    backgroundColor: '#FED255',
  },
  content: {
    paddingHorizontal: 20,
    paddingTop: 16,
  },
  stepSection: {},
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
  },
  sectionSubtitle: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 3,
    marginBottom: 14,
  },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F8FAFC',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginTop: 10,
  },
  dateBox: {
    flex: 1,
  },
  dateBoxLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.5,
    color: '#64748B',
  },
  dateBoxValue: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
    marginTop: 2,
  },
  dateBoxSub: {
    fontSize: 11,
    color: '#94A3B8',
    marginTop: 1,
  },
  durationPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginHorizontal: 8,
    gap: 4,
  },
  durationPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#0F172A',
  },
  inputGroupLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.5,
    color: '#64748B',
    marginTop: 16,
    marginBottom: 8,
  },
  pillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  quickDurationPill: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: '#F1F5F9',
  },
  quickDurationPillActive: {
    backgroundColor: '#0F172A',
  },
  quickDurationText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
  },
  quickDurationTextActive: {
    color: '#FFFFFF',
  },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  stepperLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#0F172A',
  },
  stepperSub: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 1,
  },
  stepperControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  stepperBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  stepperBtnDisabled: {
    opacity: 0.5,
    backgroundColor: '#F1F5F9',
  },
  stepperValue: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
    minWidth: 18,
    textAlign: 'center',
  },
  primaryActionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FED255',
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 20,
    marginTop: 22,
    ...shadows.card,
  },
  primaryActionText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
  },
  suiteCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    overflow: 'hidden',
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    marginBottom: 14,
    ...shadows.card,
  },
  suiteCardSelected: {
    borderColor: '#C9A227',
    backgroundColor: '#FFFDF5',
  },
  suiteImage: {
    width: '100%',
    height: 140,
    backgroundColor: '#E2E8F0',
  },
  suiteBadge: {
    position: 'absolute',
    top: 10,
    right: 10,
    backgroundColor: 'rgba(15, 23, 42, 0.85)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  suiteBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#FED255',
    letterSpacing: 0.5,
  },
  suiteCardBody: {
    padding: 14,
  },
  suiteHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  suiteName: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
  },
  suiteTagline: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 2,
    lineHeight: 15,
  },
  suitePrice: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
  },
  suitePriceSub: {
    fontSize: 10,
    color: '#64748B',
  },
  suiteSpecsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 10,
    gap: 12,
  },
  specItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  specText: {
    fontSize: 11,
    color: '#64748B',
  },
  amenitiesTagsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 10,
  },
  amenityPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#F1F5F9',
  },
  amenityPillText: {
    fontSize: 10,
    color: '#475569',
  },
  suiteCardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  totalEstimateText: {
    fontSize: 12,
    color: '#64748B',
  },
  selectIndicator: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  selectIndicatorActive: {
    backgroundColor: '#FED255',
  },
  stepperNavRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 18,
  },
  backButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F1F5F9',
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 16,
    gap: 4,
  },
  backButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#475569',
  },
  formRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  inputLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.5,
    color: '#64748B',
    marginBottom: 6,
  },
  textInput: {
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    color: '#0F172A',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  paymentMethodList: {
    gap: 8,
    marginTop: 6,
  },
  paymentMethodCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  paymentMethodCardActive: {
    borderColor: '#C9A227',
    backgroundColor: '#FFFDF5',
  },
  paymentMethodTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
  },
  discountPill: {
    backgroundColor: '#DCFCE7',
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
    marginBottom: 4,
  },
  discountPillText: {
    color: '#15803D',
    fontSize: 11,
    fontWeight: '700',
  },
  oldPrice: {
    fontSize: 12,
    color: '#94A3B8',
    textDecorationLine: 'line-through',
  },
  gateCard: {
    backgroundColor: '#F8FAFC',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 16,
    marginBottom: 8,
  },
  gateTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
    marginTop: 4,
  },
  gateBody: {
    fontSize: 13,
    color: '#64748B',
    marginTop: 4,
    lineHeight: 18,
  },
  gateBtn: {
    marginTop: 14,
    height: 48,
    borderRadius: 12,
    backgroundColor: '#0B1F3A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  gateBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  bookingAsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#F0FDF4',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 4,
  },
  bookingAsText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: '#14532D',
  },
  paymentMethodSub: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 1,
  },
  priceBreakdownCard: {
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    padding: 14,
    marginTop: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  priceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  priceLabel: {
    fontSize: 12,
    color: '#64748B',
  },
  priceValue: {
    fontSize: 12,
    color: '#0F172A',
    fontWeight: '600',
  },
  priceRowTotal: {
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    paddingTop: 8,
    marginTop: 4,
    marginBottom: 0,
  },
  totalLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  totalValue: {
    fontSize: 16,
    fontWeight: '800',
    color: '#C9A227',
  },
  confirmationSection: {
    alignItems: 'center',
    paddingVertical: 12,
  },
  successIconBadge: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#FED255',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
    ...shadows.card,
  },
  confirmHeader: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0F172A',
  },
  confirmSub: {
    fontSize: 12,
    color: '#64748B',
    textAlign: 'center',
    marginTop: 4,
    paddingHorizontal: 20,
  },
  voucherCard: {
    width: '100%',
    backgroundColor: '#0F172A',
    borderRadius: 20,
    padding: 18,
    marginTop: 20,
    ...shadows.floating,
  },
  voucherHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  voucherHotelBrand: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.5,
    color: '#94A3B8',
  },
  confirmedStatusPill: {
    backgroundColor: '#10B981',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  confirmedStatusText: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.5,
    color: '#FFFFFF',
  },
  voucherDetailsGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 14,
  },
  voucherItem: {
    flex: 1,
  },
  voucherItemLabel: {
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 0.5,
    color: '#64748B',
    marginBottom: 2,
  },
  voucherItemValue: {
    fontSize: 13,
    fontWeight: '600',
    color: '#F8FAFC',
  },
  voucherItemValueBold: {
    fontSize: 16,
    fontWeight: '800',
    color: '#FED255',
    letterSpacing: 1,
  },
  voucherItemValueCode: {
    fontSize: 16,
    fontWeight: '800',
    color: '#38BDF8',
    letterSpacing: 1,
  },
  copyableRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  voucherDivider: {
    height: 1,
    backgroundColor: '#1E293B',
    marginVertical: 12,
  },
  secondaryDoneBtn: {
    paddingVertical: 12,
    marginTop: 8,
  },
  secondaryDoneText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#64748B',
  },
});
