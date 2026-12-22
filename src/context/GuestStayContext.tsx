import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { Platform } from 'react-native';
import * as Haptics from 'expo-haptics';
import {
  KeyStatus,
  DoorLockState,
  ClimateState,
  LightingPreset,
  ServiceRequest,
  MenuItem,
  ValetState,
  ReservationInfo,
  ChatMessage,
  TvState,
  FridgeState,
  LightState,
  PastStayItem,
} from '../types';
import { guestApi, imagePart, GuestRequestItem, GuestAccount, IdDocumentType, RegisterGuestInput } from '../services/guestApi';
import { biometricsService } from '../services/biometricsService';
import { sessionStore } from '../services/sessionStore';

interface ToastData {
  id: string;
  title: string;
  message: string;
  type: 'success' | 'info' | 'alert';
}

interface GuestStayContextType {
  reservation: ReservationInfo;
  doorState: DoorLockState;
  keyStatus: KeyStatus;
  dndActive: boolean;
  climate: ClimateState;
  lightingScene: LightingPreset;
  tv: TvState;
  fridge: FridgeState;
  light: LightState;
  requests: ServiceRequest[];
  valet: ValetState;
  cart: { [itemId: string]: number };
  chatMessages: ChatMessage[];
  toast: ToastData | null;
  unlockCountdown: number;

  // Backend Integration State
  backendOnline: boolean;
  isAuthenticated: boolean;
  isRestoringSession: boolean;
  sessionToken: string | null;
  apiBaseUrl: string;
  hasActiveRoom: boolean;

  cleaningRequested: boolean;
  roomDevices: any[];
  // False when the device is missing or its room controller isn't reporting; its controls should be disabled
  isDeviceOnline: (type: 'thermostat' | 'light' | 'tv' | 'fridge' | 'curtain') => boolean;
  hotelInfo: {
    hotelName: string;
    logoUrl?: string | null;
    primaryColor?: string;
    accentColor?: string;
    receptionPhone: string | null;
    faqs: { question: string; answer: string }[];
    privacyNotice: string | null;
    quickLinks: { title: string; url: string; icon?: string }[];
  } | null;

  // Actions
  unlockDoor: () => Promise<void>;
  lockDoor: () => void;
  toggleDnd: () => Promise<void>;
  toggleCleaningRequested: (note?: string) => Promise<void>;
  cancelRequest: (requestId: string) => Promise<boolean>;
  sendDeviceCommand: (type: 'thermostat' | 'light' | 'curtain' | 'tv' | 'fridge' | 'other', command: Record<string, any>) => Promise<boolean>;
  submitFeedbackWithPhotos: (rating: number, category: string, comment: string, photos?: string[], markAsIssue?: boolean) => Promise<boolean>;
  fetchHotelInfo: () => Promise<void>;
  adjustTargetTemp: (delta: number) => void;
  setClimateMode: (mode: ClimateState['mode']) => void;
  setFanSpeed: (speed: ClimateState['fanSpeed']) => void;
  toggleAcPower: () => void;
  toggleEcoMode: () => void;
  setLightingScene: (scene: LightingPreset) => void;
  toggleLightPower: () => void;
  setLightBrightness: (level: number) => void;
  toggleLightZone: (zone: 'ceiling' | 'bedside' | 'bath') => void;
  toggleTvPower: () => void;
  adjustTvVolume: (delta: number) => void;
  toggleTvMute: () => void;
  setTvSource: (source: TvState['source'], appName?: string) => void;
  toggleFridgePower: () => void;
  adjustFridgeTemp: (delta: number) => void;
  setFridgeMode: (mode: FridgeState['mode']) => void;
  requestHousekeeping: (serviceTitle: string, note?: string) => Promise<void>;
  requestService: (
    category: 'housekeeping' | 'amenities' | 'maintenance' | 'food' | 'laundry' | 'other',
    title: string,
    note?: string,
    successMessage?: string
  ) => Promise<boolean>;
  requestValet: () => void;
  cancelValet: () => void;
  addToCart: (item: MenuItem) => void;
  removeFromCart: (itemId: string) => void;
  clearCart: () => void;
  placeDiningOrder: () => Promise<void>;
  sendChatMessage: (text: string) => void;
  showToast: (title: string, message: string, type?: 'success' | 'info' | 'alert') => void;
  dismissToast: () => void;
  simulateNfcTap: () => void;

  // 11 Endpoints API Actions
  loginWithSession: (token: string) => Promise<boolean>;
  loginWithCode: (roomNumber: string, code: string) => Promise<boolean>;
  loginWithReference: (reference: string, lastName: string) => Promise<boolean>;
  loginWithQr: (qrData: string) => Promise<boolean>;
  stayHistory: PastStayItem[];
  registerGuest: (data: RegisterGuestInput) => Promise<{ success: boolean; code?: string; message?: string }>;
  // Signed-in guest's account; idOnFile must be true before booking
  account: GuestAccount | null;
  uploadIdDocument: (input: { idType: IdDocumentType; idImageUri: string; state?: string; nationality?: string }) => Promise<boolean>;
  loginWithPassword: (email: string, password: string) => Promise<boolean>;
  loginWithEmail: (email: string, lastName?: string) => Promise<boolean>;
  forgotPassword: (email: string) => Promise<{ success: boolean; message?: string }>;
  resetPassword: (data: { email: string; code: string; newPassword: string }) => Promise<{ success: boolean; message?: string }>;
  fetchStayHistory: () => Promise<PastStayItem[]>;
  logout: () => Promise<void>;
  refreshStayData: () => Promise<void>;
  submitStayFeedback: (rating: number, category?: string, comment?: string) => Promise<boolean>;
  reportRoomIssue: (category: string, description: string) => Promise<boolean>;
  registerDeviceToken: (pushToken: string) => Promise<boolean>;
  setCustomApiUrl: (url: string) => void;
  linkBooking: (data: { bookingCode?: string; reference?: string; lastName?: string; qrToken?: string; qrData?: string }) => Promise<{ success: boolean; message?: string }>;

  // Biometrics Authentication
  isBiometricsSupported: boolean;
  isBiometricsEnabled: boolean;
  biometricTypeLabel: string;
  savedBiometricEmail: string | null;
  enableBiometrics: (email?: string, password?: string) => Promise<{ success: boolean; error?: string }>;
  disableBiometrics: () => Promise<void>;
  loginWithBiometrics: () => Promise<boolean>;
  // Offer to turn on biometrics right after a password sign-in (shown by App)
  biometricOffer: { email: string; password: string } | null;
  dismissBiometricOffer: () => void;
}

const emptyReservation: ReservationInfo = {
  hotelName: '',
  suiteNumber: '',
  suiteType: '',
  guestName: '',
  vipTier: '',
  checkInDate: '',
  checkOutDate: '',
  checkOutTime: '',
  wifiNetwork: '',
  wifiPassword: '',
  roomPin: '',
  hotelAddress: '',
  conciergePhone: '',
};

const defaultClimate: ClimateState = {
  power: true,
  currentTemp: 70,
  targetTemp: 70,
  mode: 'cool',
  fanSpeed: 'auto',
  ecoMode: false,
  humidity: 45,
};

const defaultValet: ValetState = {
  status: 'parked',
  carModel: '',
  plate: '',
  etaMinutes: 0,
  valetTicket: '',
};

const defaultTv: TvState = {
  power: false,
  volume: 20,
  muted: false,
  source: 'streaming',
  appName: '',
};

const defaultFridge: FridgeState = {
  power: true,
  temp: 38,
  mode: 'standard',
  doorClosed: true,
};

const defaultLight: LightState = {
  power: false,
  brightness: 80,
  scene: 'relax',
  zones: {
    ceiling: false,
    bedside: false,
    bath: false,
  },
};

const defaultMessages: ChatMessage[] = [];

const GuestStayContext = createContext<GuestStayContextType | undefined>(undefined);

export const GuestStayProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [reservation, setReservation] = useState<ReservationInfo>(emptyReservation);
  const [doorState, setDoorState] = useState<DoorLockState>('locked');
  const [keyStatus, setKeyStatus] = useState<KeyStatus>('offline');
  const [dndActive, setDndActive] = useState<boolean>(false);
  const [climate, setClimate] = useState<ClimateState>(defaultClimate);
  const [lightingScene, setLightingScene] = useState<LightingPreset>('relax');
  const [tv, setTv] = useState<TvState>(defaultTv);
  const [fridge, setFridge] = useState<FridgeState>(defaultFridge);
  const [light, setLight] = useState<LightState>(defaultLight);
  const [valet, setValet] = useState<ValetState>(defaultValet);
  const [cart, setCart] = useState<{ [itemId: string]: number }>({});
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>(defaultMessages);
  const [toast, setToast] = useState<ToastData | null>(null);
  const [unlockCountdown, setUnlockCountdown] = useState<number>(0);

  // Backend Integration States
  const [backendOnline, setBackendOnline] = useState<boolean>(false);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [isRestoringSession, setIsRestoringSession] = useState<boolean>(true);
  const [sessionToken, setSessionToken] = useState<string | null>(null);
  const [apiBaseUrl, setApiBaseUrl] = useState<string>(guestApi.getBaseUrl());
  const [hasActiveRoom, setHasActiveRoom] = useState<boolean>(false);

  // Keep guestApi's in-memory token synced with React state (survives Metro Fast Refresh of guestApi.ts)
  useEffect(() => {
    if (sessionToken && guestApi.getToken() !== sessionToken) {
      guestApi.setToken(sessionToken);
    }
  }, [sessionToken]);

  const [cleaningRequested, setCleaningRequested] = useState<boolean>(false);
  const [roomDevices, setRoomDevices] = useState<any[]>([]);
  const [hotelInfo, setHotelInfo] = useState<{
    hotelName: string;
    logoUrl?: string | null;
    primaryColor?: string;
    accentColor?: string;
    receptionPhone: string | null;
    faqs: { question: string; answer: string }[];
    privacyNotice: string | null;
    quickLinks: { title: string; url: string; icon?: string }[];
  } | null>(null);

  // Real requests from backend (no mock requests)
  const [requests, setRequests] = useState<ServiceRequest[]>([]);
  const [stayHistory, setStayHistory] = useState<PastStayItem[]>([]);

  // Biometric Authentication States
  const [isBiometricsSupported, setIsBiometricsSupported] = useState<boolean>(false);
  const [isBiometricsEnabled, setIsBiometricsEnabled] = useState<boolean>(false);
  const [biometricTypeLabel, setBiometricTypeLabel] = useState<string>('Fingerprint');
  const [savedBiometricEmail, setSavedBiometricEmail] = useState<string | null>(null);
  const [currentUserEmail, setCurrentUserEmail] = useState<string | null>(null);
  const [account, setAccount] = useState<GuestAccount | null>(null);
  const [biometricOffer, setBiometricOffer] = useState<{ email: string; password: string } | null>(null);
  const dismissBiometricOffer = () => setBiometricOffer(null);

  const triggerHaptic = (style: Haptics.ImpactFeedbackStyle = Haptics.ImpactFeedbackStyle.Medium) => {
    try {
      Haptics.impactAsync(style);
    } catch {
      // safe fallback
    }
  };

  const triggerNotificationHaptic = (type: Haptics.NotificationFeedbackType) => {
    try {
      Haptics.notificationAsync(type);
    } catch {
      // safe fallback
    }
  };

  const showToast = (title: string, message: string, type: 'success' | 'info' | 'alert' = 'info') => {
    const id = Date.now().toString();
    setToast({ id, title, message, type });
  };

  const dismissToast = () => {
    setToast(null);
  };

  // Initialize Biometrics on mount
  useEffect(() => {
    let isMounted = true;
    const initBiometrics = async () => {
      try {
        const status = await biometricsService.checkBiometricsStatus();
        if (!isMounted) return;
        setIsBiometricsSupported(status.available);
        setBiometricTypeLabel(status.label);

        const isEnabled = await biometricsService.isBiometricLoginEnabled();
        if (!isMounted) return;
        setIsBiometricsEnabled(isEnabled);

        if (isEnabled) {
          const creds = await biometricsService.getSavedBiometricCredentials();
          if (isMounted && creds.email) {
            setSavedBiometricEmail(creds.email);
          }
        }
      } catch (err) {
        console.warn('Failed to initialize biometrics:', err);
      }
    };
    initBiometrics();
    return () => {
      isMounted = false;
    };
  }, []);

  // Check backend health on mount and periodically
  useEffect(() => {
    let isMounted = true;
    const checkConnection = async () => {
      const { online } = await guestApi.checkHealth();
      if (isMounted) {
        setBackendOnline(online);
      }
    };

    checkConnection();
    const interval = setInterval(checkConnection, 12000);
    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, [apiBaseUrl]);

  const syncDevicesSnapshot = (devices: any[], eco?: any) => {
    setRoomDevices(devices);
    const isParlor = (d: any) => Boolean(d?.name?.toLowerCase().includes('parlor'));
    const thermo = devices.find((dev: any) => dev.type === 'thermostat' && !isParlor(dev)) || devices.find((dev: any) => dev.type === 'thermostat');
    if (thermo?.state) {
      const setpointC = thermo.state.setpoint;
      const setpointF = setpointC !== undefined ? Math.round((setpointC * 9) / 5 + 32) : undefined;
      const ambientF = thermo.state.temperature !== undefined ? Math.round((thermo.state.temperature * 9) / 5 + 32) : undefined;
      const acPower = thermo.state.power ?? thermo.state.on;
      setClimate((prev) => ({
        ...prev,
        ...(acPower !== undefined ? { power: Boolean(acPower) } : {}),
        ...(setpointF !== undefined ? { targetTemp: setpointF } : {}),
        ...(ambientF !== undefined ? { currentTemp: ambientF } : {}),
        ...(thermo.state.humidity !== undefined ? { humidity: Math.round(thermo.state.humidity) } : {}),
        mode: thermo.state.mode || prev.mode,
        fanSpeed: (thermo.state.fan === 'medium' ? 'med' : thermo.state.fan) || prev.fanSpeed,
        ecoMode: Boolean(eco?.active ?? thermo.eco),
      }));
    }
    const lightDev =
      devices.find((dev: any) => dev.type === 'light' && dev.name === 'Suite Light') ||
      devices.find((dev: any) => dev.type === 'light' && !isParlor(dev)) ||
      devices.find((dev: any) => dev.type === 'light');
    if (lightDev?.state?.on !== undefined) {
      setLight((prev) => ({ ...prev, power: Boolean(lightDev.state.on) }));
    }
    const tvDev = devices.find((dev: any) => dev.type === 'tv' && !isParlor(dev)) || devices.find((dev: any) => dev.type === 'tv');
    if (tvDev && (tvDev.state?.power !== undefined || tvDev.state?.on !== undefined)) {
      setTv((prev) => ({ ...prev, power: Boolean(tvDev.state.power ?? tvDev.state.on) }));
    }
    const fridgeDev =
      devices.find((dev: any) => !isParlor(dev) && (dev.type === 'other' || dev.name?.toLowerCase().includes('fridge') || dev.name?.toLowerCase().includes('minibar'))) ||
      devices.find((dev: any) => dev.type === 'other' || dev.name?.toLowerCase().includes('fridge') || dev.name?.toLowerCase().includes('minibar'));
    if (fridgeDev && (fridgeDev.state?.power !== undefined || fridgeDev.state?.on !== undefined)) {
      setFridge((prev) => ({ ...prev, power: Boolean(fridgeDev.state.power ?? fridgeDev.state.on) }));
    }
  };

  // Keep device & request status fresh every 15s so admin changes sync live to the mobile app
  useEffect(() => {
    if (!sessionToken || !hasActiveRoom) return;
    let alive = true;
    const refresh = () => {
      guestApi.getRoomDevices().then((res) => {
        if (alive && res.success && res.data?.devices) {
          syncDevicesSnapshot(res.data.devices, res.data.eco);
        }
      }).catch(() => {});
      guestApi.getRequests().then((reqRes) => {
        if (alive && reqRes.success && Array.isArray(reqRes.data)) {
          const mapped = reqRes.data.map((r: GuestRequestItem) => ({
            id: String(r.id),
            type: (r.category === 'food' ? 'dining' : 'housekeeping') as any,
            title: r.category ? r.category.toUpperCase() : 'Guest Request',
            detail: r.description || 'Dispatched to hotel staff',
            status: (
              r.status === 'completed' || r.status === 'resolved'
                ? 'completed'
                : r.status === 'in_progress' || r.status === 'assigned'
                  ? 'in_progress'
                  : 'pending'
            ) as any,
            timeRequested: r.createdAt
              ? new Date(r.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
              : 'Just now',
          }));
          setRequests(mapped);
        }
      }).catch(() => {});
    };
    const interval = setInterval(refresh, 15000);
    return () => {
      alive = false;
      clearInterval(interval);
    };
  }, [sessionToken, hasActiveRoom]);

  // Initial backend health check on mount
  useEffect(() => {
    const checkServer = async () => {
      const { online } = await guestApi.checkHealth();
      setBackendOnline(online);
      // Fetch public hotel info
      const infoRes = await guestApi.getHotelInfo();
      if (infoRes.success && infoRes.data) {
        setHotelInfo(infoRes.data);
      }
    };

    checkServer();
  }, []);

  // Load live data from the backend
  const loadBackendData = async () => {
    try {
      // 3. GET /guest/me
      const meRes = await guestApi.getMe();
      await fetchStayHistory().catch(() => { });
      // Account profile (state, nationality, whether an ID is on file)
      const accountRes = await guestApi.getAccount().catch(() => null);
      if (accountRes?.success && accountRes.data) setAccount(accountRes.data);
      if (meRes.success && meRes.data) {
        const d = meRes.data;
        const arrivalStr = d.stay?.arrival
          ? new Date(d.stay.arrival).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
          : '';
        const departureStr = d.stay?.departure
          ? new Date(d.stay.departure).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
          : '';

        const suiteNum = d.room?.number ? `Suite ${d.room.number}` : (d.stay?.reference ? `Stay ${d.stay.reference}` : 'Suite Assigned');
        const suiteType = d.room?.roomType || 'Standard Room';
        const guestFullName = d.guest ? `${d.guest.firstName || ''} ${d.guest.lastName || ''}`.trim() : 'Guest';
        if (d.guest?.email) {
          setCurrentUserEmail(d.guest.email);
        }

        setReservation({
          hotelName: d.hotel?.name || 'SmartStay Hotel',
          suiteNumber: suiteNum,
          suiteType: suiteType,
          guestName: guestFullName || 'Guest',
          vipTier: 'Verified Guest',
          checkInDate: arrivalStr,
          checkOutDate: departureStr,
          checkOutTime: '11:00 AM',
          wifiNetwork: `${d.hotel?.name || 'SmartStay'}_Guest`,
          wifiPassword: d.stay?.reference || '',
          roomPin: '',
          hotelAddress: d.hotel?.name || 'SmartStay Hotel',
          conciergePhone: d.hotel?.receptionPhone || '',
        });

        if (d.roomStatus?.dnd !== undefined) {
          setDndActive(Boolean(d.roomStatus.dnd));
        } else if (d.room?.dnd !== undefined) {
          setDndActive(Boolean(d.room.dnd));
        }

        if (d.roomStatus?.cleaningRequested !== undefined) {
          setCleaningRequested(Boolean(d.roomStatus.cleaningRequested));
        }

        const isRoomAllocated = Boolean(
          d.room?.number &&
          d.room.number !== 'Pending' &&
          d.room.number !== 'Suite Pending' &&
          d.room.number !== 'Unassigned' &&
          Boolean(d.stay?.checkedInAt)
        );
        setHasActiveRoom(isRoomAllocated);
        if (d.hotel) {
          setHotelInfo((prev) => ({
            hotelName: d.hotel.name || prev?.hotelName || 'SmartStay',
            logoUrl: d.hotel.logoUrl ?? prev?.logoUrl ?? null,
            primaryColor: d.hotel.primaryColor || prev?.primaryColor,
            accentColor: d.hotel.accentColor || prev?.accentColor,
            receptionPhone: d.hotel.receptionPhone ?? prev?.receptionPhone ?? null,
            faqs: prev?.faqs || [],
            privacyNotice: prev?.privacyNotice ?? null,
            quickLinks: prev?.quickLinks || [],
          }));
        }
      }

      // 4. GET /guest/key
      const keysRes = await guestApi.getKeys();
      if (keysRes.success) {
        setKeyStatus('connected');
      } else {
        setKeyStatus('offline');
      }

      // GET /guest/devices (Smart room devices)
      const devRes = await guestApi.getRoomDevices();
      if (devRes.success && devRes.data?.devices) {
        syncDevicesSnapshot(devRes.data.devices, devRes.data.eco);
      }

      // GET /guest/preferences (Sync saved target comfort)
      const prefRes = await guestApi.getPreferences();
      if (prefRes.success && prefRes.data?.preferences?.temperature?.setpoint) {
        const setpointC = prefRes.data.preferences.temperature.setpoint;
        const setpointF = Math.round((setpointC * 9) / 5 + 32);
        setClimate((prev) => ({ ...prev, targetTemp: setpointF }));
      }

      // GET /guest/info (Hotel policies, FAQs)
      const infoRes = await guestApi.getHotelInfo();
      if (infoRes.success && infoRes.data) {
        setHotelInfo(infoRes.data);
      }

      // 7. GET /guest/requests
      const reqRes = await guestApi.getRequests();
      if (reqRes.success && Array.isArray(reqRes.data)) {
        const mapped = reqRes.data.map((r: GuestRequestItem) => ({
          id: String(r.id),
          type: (r.category === 'food' ? 'dining' : 'housekeeping') as any,
          title: r.category ? r.category.toUpperCase() : 'Guest Request',
          detail: r.description || 'Dispatched to hotel staff',
          status: (r.status === 'done' || r.status === 'completed'
            ? 'completed'
            : r.status === 'cancelled'
              ? 'cancelled'
              : r.status === 'in_progress'
                ? 'in_progress'
                : 'pending') as ServiceRequest['status'],
          timeRequested: r.createdAt ? new Date(r.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Recently',
        }));
        setRequests(mapped);
      }
    } catch {
      // Keep state resilient
    }
  };

  const loginWithSession = async (token: string): Promise<boolean> => {
    triggerHaptic(Haptics.ImpactFeedbackStyle.Medium);
    guestApi.setToken(token);
    setSessionToken(token);
    await loadBackendData();
    setIsAuthenticated(true);
    triggerNotificationHaptic(Haptics.NotificationFeedbackType.Success);
    showToast('Room Access Granted', 'Your digital key is active!', 'success');
    return true;
  };

  // 1. POST /guest/login (Login with code or room)
  const loginWithCode = async (roomNumber: string, code: string): Promise<boolean> => {
    triggerHaptic(Haptics.ImpactFeedbackStyle.Medium);
    const accessCode = (code || roomNumber).trim();
    showToast('Authenticating', `Connecting with code ${accessCode}...`, 'info');

    const res = await guestApi.createSession({ bookingCode: accessCode });
    if (res.success && res.data?.token) {
      setSessionToken(res.data.token);
      await loadBackendData();
      setIsAuthenticated(true);
      triggerNotificationHaptic(Haptics.NotificationFeedbackType.Success);
      showToast('Welcome to SmartStay', 'Verified stay session', 'success');
      return true;
    } else {
      triggerNotificationHaptic(Haptics.NotificationFeedbackType.Error);
      showToast('Sign In Failed', res.message || 'Invalid access code.', 'alert');
      return false;
    }
  };

  // 1b. POST /guest/login (Login with reference + lastName)
  const loginWithReference = async (reference: string, lastName: string): Promise<boolean> => {
    triggerHaptic(Haptics.ImpactFeedbackStyle.Medium);
    showToast('Authenticating', `Looking up booking ${reference}...`, 'info');

    const res = await guestApi.createSession({ reference: reference.trim(), lastName: lastName.trim() });
    if (res.success && res.data?.token) {
      setSessionToken(res.data.token);
      await loadBackendData();
      setIsAuthenticated(true);
      triggerNotificationHaptic(Haptics.NotificationFeedbackType.Success);
      showToast('Welcome to SmartStay', `Verified booking for ${lastName}`, 'success');
      return true;
    } else {
      triggerNotificationHaptic(Haptics.NotificationFeedbackType.Error);
      showToast('Sign In Failed', res.message || 'Booking not found or not checked in.', 'alert');
      return false;
    }
  };

  const fetchStayHistory = async (): Promise<PastStayItem[]> => {
    try {
      const res = await guestApi.getStayHistory();
      if (res.success && res.data) {
        setStayHistory(res.data);
        return res.data;
      }
    } catch (err) {
      console.warn('Failed to fetch stay history:', err);
    }
    return [];
  };

  // Restore a saved session on launch so guests don't have to sign in again
  useEffect(() => {
    let isMounted = true;
    const restore = async () => {
      try {
        const saved = await sessionStore.load();
        if (!saved) return;
        guestApi.setToken(saved);
        const meRes = await guestApi.getMe();
        if (!isMounted) return;
        if (meRes.success && meRes.data) {
          setSessionToken(saved);
          await loadBackendData();
          if (isMounted) setIsAuthenticated(true);
        } else {
          guestApi.setToken(null);
          await sessionStore.clear();
        }
      } catch {
        guestApi.setToken(null);
      } finally {
        if (isMounted) setIsRestoringSession(false);
      }
    };
    restore();
    return () => {
      isMounted = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Persist the session token whenever it changes (after the initial restore finishes)
  useEffect(() => {
    if (isRestoringSession) return;
    if (sessionToken) {
      sessionStore.save(sessionToken);
    } else {
      sessionStore.clear();
    }
  }, [sessionToken, isRestoringSession]);

  /** Adds or replaces the signed-in guest's ID photo (needed before booking). */
  const uploadIdDocument = async (input: {
    idType: IdDocumentType;
    idImageUri: string;
    state?: string;
    nationality?: string;
  }): Promise<boolean> => {
    const res = await guestApi.uploadIdDocument(input);
    if (res.success && res.data) {
      setAccount(res.data);
      triggerNotificationHaptic(Haptics.NotificationFeedbackType.Success);
      showToast('ID Saved', 'You can now book rooms in the app.', 'success');
      return true;
    }
    triggerNotificationHaptic(Haptics.NotificationFeedbackType.Error);
    showToast('ID Not Saved', res.message || 'Please try a clearer photo.', 'alert');
    return false;
  };

  const registerGuest = async (data: RegisterGuestInput): Promise<{ success: boolean; code?: string; message?: string }> => {
    triggerHaptic(Haptics.ImpactFeedbackStyle.Medium);
    showToast('Creating Account', 'Registering your SmartStay profile...', 'info');
    const res = await guestApi.registerGuest(data);
    if (res.success) {
      if (res.data?.session?.token) {
        setSessionToken(res.data.session.token);
        await loadBackendData();
        setIsAuthenticated(true);
        if (isBiometricsSupported && !isBiometricsEnabled) {
          setBiometricOffer({ email: data.email, password: data.password });
        }
        triggerNotificationHaptic(Haptics.NotificationFeedbackType.Success);
        showToast('Welcome to SmartStay', `Welcome ${data.firstName}!`, 'success');
        return { success: true };
      }
      triggerNotificationHaptic(Haptics.NotificationFeedbackType.Success);
      showToast('Account Created', 'Welcome email sent! Please sign in with your credentials.', 'success');
      return { success: true };
    } else {
      triggerNotificationHaptic(Haptics.NotificationFeedbackType.Error);
      if (res.code === 'EMAIL_EXISTS') {
        showToast('Account Exists', 'An account with this email already exists. Switching to Sign In.', 'info');
      } else {
        showToast('Registration Error', res.message || 'Could not register.', 'alert');
      }
      return { success: false, code: res.code, message: res.message };
    }
  };

  const loginWithPassword = async (email: string, password: string): Promise<boolean> => {
    triggerHaptic(Haptics.ImpactFeedbackStyle.Medium);
    showToast('Authenticating', `Signing in ${email}...`, 'info');
    const res = await guestApi.loginWithPassword(email, password);
    if (res.success && res.data?.token) {
      setSessionToken(res.data.token);
      setCurrentUserEmail(email);
      // If biometrics is already enabled, refresh stored credentials seamlessly
      biometricsService.isBiometricLoginEnabled().then((enabled: boolean) => {
        if (enabled) {
          biometricsService.enableBiometricLogin({ email, password, token: res.data?.token }).catch(() => { });
        }
      });
      await loadBackendData();
      setIsAuthenticated(true);
      if (isBiometricsSupported && !isBiometricsEnabled) {
        setBiometricOffer({ email, password });
      }
      triggerNotificationHaptic(Haptics.NotificationFeedbackType.Success);
      showToast('Welcome Back', 'Signed in successfully', 'success');
      return true;
    } else {
      triggerNotificationHaptic(Haptics.NotificationFeedbackType.Error);
      showToast('Sign In Failed', res.message || 'Invalid email or password.', 'alert');
      return false;
    }
  };

  const loginWithEmail = async (email: string, lastName?: string): Promise<boolean> => {
    triggerHaptic(Haptics.ImpactFeedbackStyle.Medium);
    showToast('Authenticating', `Signing in ${email}...`, 'info');
    const res = await guestApi.loginWithEmail(email, lastName);
    if (res.success && res.data?.token) {
      setSessionToken(res.data.token);
      await loadBackendData();
      setIsAuthenticated(true);
      triggerNotificationHaptic(Haptics.NotificationFeedbackType.Success);
      showToast('Welcome Back', 'Signed in successfully', 'success');
      return true;
    } else {
      triggerNotificationHaptic(Haptics.NotificationFeedbackType.Error);
      showToast('Sign In Failed', res.message || 'Email not found on an active or past stay.', 'alert');
      return false;
    }
  };

  const forgotPassword = async (email: string): Promise<{ success: boolean; message?: string }> => {
    triggerHaptic(Haptics.ImpactFeedbackStyle.Medium);
    showToast('Sending Code', 'Dispatching password reset verification...', 'info');
    const res = await guestApi.forgotPassword(email);
    if (res.success) {
      triggerNotificationHaptic(Haptics.NotificationFeedbackType.Success);
      showToast('Code Dispatched', res.message || 'Check your email inbox for your 6-digit code.', 'success');
      return { success: true, message: res.message };
    } else {
      triggerNotificationHaptic(Haptics.NotificationFeedbackType.Error);
      showToast('Request Failed', res.message || 'Unable to send reset code.', 'alert');
      return { success: false, message: res.message };
    }
  };

  const resetPassword = async (data: { email: string; code: string; newPassword: string }): Promise<{ success: boolean; message?: string }> => {
    triggerHaptic(Haptics.ImpactFeedbackStyle.Medium);
    showToast('Updating Password', 'Validating verification code...', 'info');
    const res = await guestApi.resetPassword(data);
    if (res.success) {
      triggerNotificationHaptic(Haptics.NotificationFeedbackType.Success);
      showToast('Password Reset', res.message || 'Password updated. Please sign in.', 'success');
      return { success: true, message: res.message };
    } else {
      triggerNotificationHaptic(Haptics.NotificationFeedbackType.Error);
      showToast('Reset Failed', res.message || 'Invalid or expired code.', 'alert');
      return { success: false, message: res.message };
    }
  };

  // 1c. POST /guest/login (Login with QR code token or scanned payload)
  const loginWithQr = async (qrData: string): Promise<boolean> => {
    triggerHaptic(Haptics.ImpactFeedbackStyle.Medium);
    let token = qrData.trim();
    let bookingCode: string | undefined;

    // Check if JSON
    if (token.startsWith('{') && token.endsWith('}')) {
      try {
        const parsed = JSON.parse(token);
        if (parsed.qrToken) token = parsed.qrToken;
        else if (parsed.token) token = parsed.token;
        if (parsed.accessCode) bookingCode = parsed.accessCode;
        else if (parsed.code) bookingCode = parsed.code;
      } catch {
        // use raw
      }
    } else if (token.includes('token=')) {
      // URL parsing
      try {
        const urlMatch = token.match(/[?&]token=([^&]+)/);
        if (urlMatch && urlMatch[1]) {
          token = decodeURIComponent(urlMatch[1]);
        }
      } catch {
        // use raw
      }
    }

    showToast('Verifying QR Pass', 'Validating digital credentials with concierge...', 'info');

    // First attempt QR token login
    let res = await guestApi.createSession({ qrToken: token });

    // Fallback: if token was an access code or failed with qrToken and we have bookingCode
    if (!res.success && bookingCode) {
      res = await guestApi.createSession({ bookingCode });
    }
    if (!res.success && token.length <= 12) {
      res = await guestApi.createSession({ bookingCode: token });
    }

    if (res.success && res.data?.token) {
      setSessionToken(res.data.token);
      await loadBackendData();
      setIsAuthenticated(true);
      triggerNotificationHaptic(Haptics.NotificationFeedbackType.Success);
      showToast('Welcome to SmartStay', 'QR pass verified successfully', 'success');
      return true;
    } else {
      triggerNotificationHaptic(Haptics.NotificationFeedbackType.Error);
      showToast('Invalid QR Pass', res.message || 'QR code expired or invalid.', 'alert');
      return false;
    }
  };

  // 2. DELETE /guest/session (Sign out)
  const logout = async () => {
    triggerHaptic(Haptics.ImpactFeedbackStyle.Light);
    await guestApi.deleteSession();
    setIsAuthenticated(false);
    setSessionToken(null);
    setBiometricOffer(null);
    setAccount(null);
    setReservation(emptyReservation);
    setHasActiveRoom(false);
    setRequests([]);
    setChatMessages([]);
    setKeyStatus('offline');
    setRoomDevices([]);
    setDoorState('locked');
    showToast('Signed Out', 'Mobile stay session terminated.', 'info');
  };

  // 5. POST /guest/key/unlock (Remote door unlock trigger)
  const unlockDoor = async () => {
    if (!hasActiveRoom) {
      triggerNotificationHaptic(Haptics.NotificationFeedbackType.Warning);
      showToast('Check-In Required', 'You have checked out. A digital key requires an active room reservation.', 'alert');
      return;
    }
    if (doorState === 'unlocking' || doorState === 'unlocked') return;

    triggerHaptic(Haptics.ImpactFeedbackStyle.Heavy);
    setDoorState('unlocking');
    showToast('Unlocking Suite', 'Cryptographic token verifying with smart deadbolt...', 'info');

    // Call live backend endpoint POST /guest/key/unlock
    try {
      const unlockRes = await guestApi.unlock();
      if (unlockRes.success) {
        setDoorState('unlocked');
        triggerNotificationHaptic(Haptics.NotificationFeedbackType.Success);
        showToast('Door Unlocked', `${reservation.suiteNumber || 'Suite'} latch disengaged. Welcome in!`, 'success');
        setUnlockCountdown(8);
      } else {
        setDoorState('locked');
        triggerNotificationHaptic(Haptics.NotificationFeedbackType.Error);
        showToast('Unlock Failed', unlockRes.message || 'Door unlock verification failed. Please try again or visit front desk.', 'alert');
      }
    } catch (err: any) {
      setDoorState('locked');
      triggerNotificationHaptic(Haptics.NotificationFeedbackType.Error);
      showToast('Unlock Failed', err?.message || 'Door unlock failed. Contact front desk.', 'alert');
    }
  };

  // Auto-relock timer countdown
  useEffect(() => {
    if (doorState === 'unlocked' && unlockCountdown > 0) {
      const timer = setTimeout(() => {
        setUnlockCountdown((prev) => {
          if (prev <= 1) {
            setDoorState('locked');
            triggerNotificationHaptic(Haptics.NotificationFeedbackType.Warning);
            showToast('Door Secured', `${reservation.suiteNumber} deadbolt re-engaged.`, 'info');
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
      return () => clearTimeout(timer);
    }
  }, [doorState, unlockCountdown, reservation.suiteNumber]);

  const lockDoor = () => {
    setDoorState('locked');
    setUnlockCountdown(0);
    triggerNotificationHaptic(Haptics.NotificationFeedbackType.Success);
    showToast('Door Secured', `${reservation.suiteNumber} is locked and armed.`, 'info');
  };

  // 6. PUT /guest/dnd (Toggle Do Not Disturb)
  const toggleDnd = async () => {
    if (!hasActiveRoom) {
      triggerNotificationHaptic(Haptics.NotificationFeedbackType.Warning);
      showToast('No Active Room', 'Room privacy controls are available once you check into a suite.', 'info');
      return;
    }
    triggerHaptic(Haptics.ImpactFeedbackStyle.Light);
    const nextState = !dndActive;
    setDndActive(nextState);

    // Call live backend endpoint PUT /guest/dnd
    const res = await guestApi.setDnd(nextState);
    if (res.success) {
      showToast(
        nextState ? 'Privacy Mode Enabled' : 'Privacy Mode Disabled',
        nextState ? 'Hotel staff and external door chime silenced.' : 'Standard service restored.',
        nextState ? 'alert' : 'info'
      );
    } else {
      setDndActive(!nextState);
      triggerNotificationHaptic(Haptics.NotificationFeedbackType.Error);
      showToast(
        'Couldn’t Update Privacy Mode',
        res.message || 'The hotel system didn’t respond. Please try again.',
        'alert'
      );
    }
  };

  // 8. POST /guest/requests (Submit new request)
  const requestHousekeeping = async (serviceTitle: string, note?: string) => {
    if (!hasActiveRoom) {
      triggerNotificationHaptic(Haptics.NotificationFeedbackType.Warning);
      showToast('Check-In Required', 'Please check into a room before requesting room services.', 'alert');
      return;
    }
    const desc = note ? `${serviceTitle} - ${note}` : serviceTitle;

    // Call live backend endpoint POST /guest/requests
    const res = await guestApi.createRequest('housekeeping', desc);
    if (res.success) {
      triggerNotificationHaptic(Haptics.NotificationFeedbackType.Success);
      showToast('Housekeeping Dispatched', `"${serviceTitle}" received by floor concierge.`, 'success');
      await loadBackendData();
    } else {
      triggerNotificationHaptic(Haptics.NotificationFeedbackType.Error);
      showToast('Request Failed', res.message || 'Unable to submit request.', 'alert');
    }
  };

  // Generic guest request (POST /guest/requests) — used for dining, check-out, etc.
  const requestService = async (
    category: 'housekeeping' | 'amenities' | 'maintenance' | 'food' | 'laundry' | 'other',
    title: string,
    note?: string,
    successMessage?: string
  ): Promise<boolean> => {
    if (!hasActiveRoom) {
      triggerNotificationHaptic(Haptics.NotificationFeedbackType.Warning);
      showToast('Check-In Required', 'Please check into a room before requesting room services.', 'alert');
      return false;
    }
    const desc = note ? `${title} - ${note}` : title;
    const res = await guestApi.createRequest(category, desc);
    if (res.success) {
      triggerNotificationHaptic(Haptics.NotificationFeedbackType.Success);
      showToast('Request Sent', successMessage || `"${title}" was sent to the hotel team.`, 'success');
      await loadBackendData();
      return true;
    }
    triggerNotificationHaptic(Haptics.NotificationFeedbackType.Error);
    showToast('Request Not Sent', res.message || 'We couldn’t reach the hotel. Please try again.', 'alert');
    return false;
  };

  // 8b. Dining Order (calls POST /guest/requests with category 'food')
  const placeDiningOrder = async () => {
    if (!hasActiveRoom) {
      triggerNotificationHaptic(Haptics.NotificationFeedbackType.Warning);
      showToast('Check-In Required', 'Please check into a room before ordering in-room dining.', 'alert');
      return;
    }
    triggerNotificationHaptic(Haptics.NotificationFeedbackType.Success);

    const itemsSummary = Object.entries(cart)
      .map(([id, qty]) => `${qty}x ${id}`)
      .join(', ');

    // Call live backend endpoint POST /guest/requests
    const res = await guestApi.createRequest('food', `In-Room Dining Order: ${itemsSummary}`);
    if (res.success) {
      clearCart();
      showToast('Order Confirmed', 'Kitchen received your selection. Direct delivery to Suite.', 'success');
      await loadBackendData();
    } else {
      showToast('Order Failed', res.message || 'Unable to place dining order.', 'alert');
    }
  };

  // 9. POST /guest/feedback (Submit rating & review)
  const submitStayFeedback = async (rating: number, category?: string, comment?: string): Promise<boolean> => {
    triggerNotificationHaptic(Haptics.NotificationFeedbackType.Success);
    const res = await guestApi.submitFeedback({ rating, category, comment });
    if (res.success) {
      showToast('Thank You', 'Your feedback was directly submitted to General Management.', 'success');
      return true;
    }
    showToast('Not Sent', res.message || 'We couldn’t reach Guest Services. Please try again.', 'alert');
    return false;
  };

  // 10. POST /guest/issues (Report maintenance or room issue)
  const reportRoomIssue = async (category: string, description: string): Promise<boolean> => {
    if (!hasActiveRoom) {
      triggerNotificationHaptic(Haptics.NotificationFeedbackType.Warning);
      showToast('Check-In Required', 'You must be checked into a room to report maintenance issues.', 'alert');
      return false;
    }
    triggerNotificationHaptic(Haptics.NotificationFeedbackType.Warning);
    const res = await guestApi.reportIssue({ category, description });
    if (res.success) {
      showToast('Issue Dispatched', 'Engineering & Chief Concierge notified immediately.', 'alert');
      return true;
    }
    showToast('Issue Not Sent', res.message || 'We couldn’t reach the hotel. Please try again or call reception.', 'alert');
    return false;
  };

  // Biometric Actions
  const enableBiometrics = async (email?: string, password?: string): Promise<{ success: boolean; error?: string }> => {
    triggerHaptic(Haptics.ImpactFeedbackStyle.Medium);
    const targetEmail = email || currentUserEmail || savedBiometricEmail;
    if (!targetEmail) {
      showToast('Account Required', 'Please sign in or provide your email to enable fingerprint login.', 'alert');
      return { success: false, error: 'Email missing' };
    }

    const res = await biometricsService.enableBiometricLogin({
      email: targetEmail,
      password,
      token: sessionToken || undefined,
    });

    if (res.success) {
      setIsBiometricsEnabled(true);
      setSavedBiometricEmail(targetEmail);
      triggerNotificationHaptic(Haptics.NotificationFeedbackType.Success);
      showToast('Biometrics Activated', `You can now use your ${biometricTypeLabel.toLowerCase()} to sign in.`, 'success');
      return { success: true };
    } else {
      triggerNotificationHaptic(Haptics.NotificationFeedbackType.Error);
      showToast('Biometrics Failed', res.error || 'Failed to activate biometric login.', 'alert');
      return { success: false, error: res.error };
    }
  };

  const disableBiometrics = async (): Promise<void> => {
    triggerHaptic(Haptics.ImpactFeedbackStyle.Light);
    await biometricsService.disableBiometricLogin();
    setIsBiometricsEnabled(false);
    setSavedBiometricEmail(null);
    showToast('Biometrics Deactivated', `${biometricTypeLabel} login has been turned off.`, 'info');
  };

  const loginWithBiometrics = async (): Promise<boolean> => {
    triggerHaptic(Haptics.ImpactFeedbackStyle.Medium);
    showToast('Authenticating', `Scan your ${biometricTypeLabel.toLowerCase()} to continue...`, 'info');

    const authenticated = await biometricsService.authenticate(`Scan your ${biometricTypeLabel.toLowerCase()} to access SmartStay`);
    if (!authenticated) {
      triggerNotificationHaptic(Haptics.NotificationFeedbackType.Error);
      showToast('Authentication Cancelled', 'Biometric scan was cancelled or not recognized.', 'alert');
      return false;
    }

    const creds = await biometricsService.getSavedBiometricCredentials();
    if (!creds.email && !creds.token) {
      showToast('No Saved Profile', 'Please sign in with password once to re-link biometrics.', 'alert');
      return false;
    }

    // 1. Try saved bearer token
    if (creds.token) {
      guestApi.setToken(creds.token);
      try {
        const meRes = await guestApi.getMe();
        if (meRes.success && meRes.data) {
          setSessionToken(creds.token);
          if (creds.email) setCurrentUserEmail(creds.email);
          await loadBackendData();
          setIsAuthenticated(true);
          triggerNotificationHaptic(Haptics.NotificationFeedbackType.Success);
          showToast('Welcome Back', `Signed in with ${biometricTypeLabel}`, 'success');
          return true;
        }
      } catch {
        // Token might have expired, try fallback below
      }
    }

    // 2. Try saved password if token expired
    if (creds.email && creds.password) {
      const loginSuccess = await loginWithPassword(creds.email, creds.password);
      if (loginSuccess) {
        if (guestApi.getToken()) {
          await biometricsService.enableBiometricLogin({
            email: creds.email,
            password: creds.password,
            token: guestApi.getToken() || undefined,
          });
        }
        return true;
      }
    }

    // 3. Try passwordless email sign-in fallback
    if (creds.email) {
      const emailRes = await guestApi.loginWithEmail(creds.email);
      if (emailRes.success && emailRes.data?.token) {
        setSessionToken(emailRes.data.token);
        setCurrentUserEmail(creds.email);
        await loadBackendData();
        setIsAuthenticated(true);
        triggerNotificationHaptic(Haptics.NotificationFeedbackType.Success);
        showToast('Welcome Back', `Signed in with ${biometricTypeLabel}`, 'success');
        return true;
      }
    }

    triggerNotificationHaptic(Haptics.NotificationFeedbackType.Error);
    showToast('Session Expired', 'Please enter your password once to refresh your biometric login.', 'alert');
    return false;
  };

  // 11. POST /guest/devices (Register push notification token)
  const registerDeviceToken = async (pushToken: string): Promise<boolean> => {
    const res = await guestApi.registerDevice(pushToken, Platform.OS === 'ios' ? 'ios' : 'android');
    return res.success;
  };

  const linkBooking = async (data: {
    bookingCode?: string;
    reference?: string;
    lastName?: string;
    qrToken?: string;
    qrData?: string;
  }): Promise<{ success: boolean; message?: string }> => {
    triggerHaptic(Haptics.ImpactFeedbackStyle.Medium);
    showToast('Linking Reservation', 'Verifying check-in credentials with hotel...', 'info');

    // Robust parsing for raw QR codes or JSON payloads
    let payload = { ...data };
    const raw = (payload.qrData || payload.qrToken || payload.bookingCode || '').trim();
    if (raw.startsWith('{') && raw.endsWith('}')) {
      try {
        const json = JSON.parse(raw);
        if (json.qrToken) payload.qrToken = json.qrToken;
        else if (json.token) payload.qrToken = json.token;
        if (json.accessCode) payload.bookingCode = json.accessCode;
        else if (json.code) payload.bookingCode = json.code;
        if (json.reference) payload.reference = json.reference;
      } catch {
        // use raw
      }
    } else if (raw.includes('token=')) {
      try {
        const match = raw.match(/[?&]token=([^&]+)/);
        if (match && match[1]) payload.qrToken = decodeURIComponent(match[1]);
      } catch {
        // use raw
      }
    }

    const res = await guestApi.linkBooking(payload);
    if (res.success) {
      await loadBackendData();
      triggerNotificationHaptic(Haptics.NotificationFeedbackType.Success);
      showToast('Room Assigned', res.message || 'Booking linked successfully. Your digital key is ready!', 'success');
      return { success: true, message: res.message };
    } else {
      triggerNotificationHaptic(Haptics.NotificationFeedbackType.Error);
      showToast('Check-In Pending', res.message || 'Could not find active check-in with these details.', 'alert');
      return { success: false, message: res.message };
    }
  };

  const setCustomApiUrl = (url: string) => {
    guestApi.setBaseUrl(url);
    setApiBaseUrl(url);
    showToast('API URL Updated', `Connecting to ${url}`, 'info');
  };

  // Room Cleaning status toggle (PUT /guest/room-status)
  const toggleCleaningRequested = async (note?: string) => {
    if (!hasActiveRoom) {
      triggerNotificationHaptic(Haptics.NotificationFeedbackType.Warning);
      showToast('No Active Room', 'Housekeeping requests are available once you check into a suite.', 'info');
      return;
    }
    triggerHaptic(Haptics.ImpactFeedbackStyle.Light);
    const nextState = !cleaningRequested;
    setCleaningRequested(nextState);

    const res = await guestApi.setCleaningRequested(nextState, note);
    if (res.success) {
      showToast(
        nextState ? 'Housekeeping Scheduled' : 'Housekeeping Cancelled',
        nextState ? 'Floor attendant notified for suite cleaning.' : 'Cleaning request cancelled.',
        'success'
      );
    } else {
      setCleaningRequested(!nextState);
      triggerNotificationHaptic(Haptics.NotificationFeedbackType.Error);
      showToast(
        nextState ? 'Cleaning Not Requested' : 'Couldn’t Cancel Cleaning',
        res.message || 'The hotel system didn’t respond. Please try again.',
        'alert'
      );
    }
  };

  // Cancel Request (POST /guest/requests/:id/cancel)
  const cancelRequest = async (requestId: string): Promise<boolean> => {
    triggerHaptic(Haptics.ImpactFeedbackStyle.Medium);
    const res = await guestApi.cancelGuestRequest(requestId);
    if (res.success) {
      setRequests((prev) =>
        prev.map((r) =>
          r.id === requestId
            ? { ...r, status: 'cancelled' as const, detail: 'Cancelled by guest' }
            : r
        )
      );
      showToast('Request Cancelled', `Service request #${requestId} has been cancelled.`, 'info');
      loadBackendData();
      return true;
    } else {
      showToast('Cancellation Failed', res.message || 'Unable to cancel this request.', 'alert');
      return false;
    }
  };

  const findRoomDevice = (
    type: 'thermostat' | 'light' | 'curtain' | 'tv' | 'fridge' | 'other',
    devicesList: any[] = roomDevices
  ) => {
    const isExactRelay = (d: any, prefix: string) =>
      typeof d.externalId === 'string' && new RegExp(`^${prefix}-\\d+$`, 'i').test(d.externalId);

    if (type === 'light') {
      return (
        devicesList.find((d: any) => d.type === 'light' && isExactRelay(d, 'light')) ||
        devicesList.find((d: any) => d.type === 'light' && d.name === 'Suite Light') ||
        devicesList.find((d: any) => d.type === 'light' && d.online !== false) ||
        devicesList.find((d: any) => d.type === 'light')
      );
    }
    if (type === 'thermostat') {
      return (
        devicesList.find((d: any) => d.type === 'thermostat' && isExactRelay(d, 'ac')) ||
        devicesList.find((d: any) => d.type === 'thermostat' && d.name === 'Air Conditioner') ||
        devicesList.find((d: any) => d.type === 'thermostat' && d.online !== false) ||
        devicesList.find((d: any) => d.type === 'thermostat')
      );
    }
    if (type === 'tv') {
      return (
        devicesList.find((d: any) => d.type === 'tv' && isExactRelay(d, 'tv')) ||
        devicesList.find((d: any) => d.type === 'tv' && d.online !== false) ||
        devicesList.find((d: any) => d.type === 'tv')
      );
    }
    if (type === 'fridge' || type === 'other') {
      return (
        devicesList.find((d: any) => isExactRelay(d, 'fridge')) ||
        devicesList.find(
          (d: any) =>
            d.type === 'other' ||
            d.name?.toLowerCase().includes('fridge') ||
            d.name?.toLowerCase().includes('minibar')
        )
      );
    }
    return devicesList.find(
      (d: any) => d.type === type || d.type?.toLowerCase().includes(type)
    );
  };


  const isDeviceOnline = (type: 'thermostat' | 'light' | 'tv' | 'fridge' | 'curtain') => {
    const device = findRoomDevice(type);
    return Boolean(device) && device.online !== false;
  };
  // Direct Device Command Actuation (POST /guest/devices/:id/command)
  const sendDeviceCommand = async (
    type: 'thermostat' | 'light' | 'curtain' | 'tv' | 'fridge' | 'other',
    command: Record<string, any>
  ): Promise<boolean> => {
    triggerHaptic(Haptics.ImpactFeedbackStyle.Light);
    let target = findRoomDevice(type);
    if (!target) {
      const devRes = await guestApi.getRoomDevices();
      if (devRes.success && devRes.data?.devices) {
        setRoomDevices(devRes.data.devices);
        target = findRoomDevice(type, devRes.data.devices);
      }
    }
    if (!target) {
      showToast('Device Unavailable', `No ${type} device found for your room.`, 'alert');
      return false;
    }

    const res = await guestApi.sendDeviceCommand(target.id, command);
    if (res.success) {
      if (res.data?.device) {
        setRoomDevices((prev) =>
          prev.map((d: any) => (d.id === res.data.device.id ? res.data.device : d))
        );
      }
      return true;
    }
    triggerNotificationHaptic(Haptics.NotificationFeedbackType.Error);
    showToast('Command Failed', res.message || `Unable to reach ${target.name || type}.`, 'alert');
    return false;
  };

  /**
   * Show a device change immediately, send it to the room, and roll the screen
   * back if the hardware rejects it (sendDeviceCommand already shows the error).
   */
  const applyDeviceChange = async <T,>(
    setter: React.Dispatch<React.SetStateAction<T>>,
    prev: T,
    next: T,
    type: 'thermostat' | 'light' | 'curtain' | 'tv' | 'fridge' | 'other',
    command: Record<string, any>,
    successToast?: [string, string]
  ): Promise<boolean> => {
    setter(next);
    const ok = await sendDeviceCommand(type, command);
    if (!ok) {
      setter(prev);
    } else if (successToast) {
      showToast(successToast[0], successToast[1], 'info');
    }
    return ok;
  };

  // TV Controls
  const toggleTvPower = () => {
    triggerHaptic(Haptics.ImpactFeedbackStyle.Medium);
    const nextPower = !tv.power;
    applyDeviceChange(setTv, tv, { ...tv, power: nextPower }, 'tv', { power: nextPower }, [
      'Smart TV',
      nextPower ? 'TV turned on' : 'TV switched to standby',
    ]);
  };

  const adjustTvVolume = (delta: number) => {
    triggerHaptic(Haptics.ImpactFeedbackStyle.Light);
    const nextVol = Math.max(0, Math.min(100, tv.volume + delta));
    applyDeviceChange(setTv, tv, { ...tv, volume: nextVol, muted: false }, 'tv', { volume: nextVol, mute: false });
  };

  const toggleTvMute = () => {
    triggerHaptic(Haptics.ImpactFeedbackStyle.Light);
    const nextMute = !tv.muted;
    applyDeviceChange(setTv, tv, { ...tv, muted: nextMute }, 'tv', { mute: nextMute }, [
      'TV Audio',
      nextMute ? 'Muted' : `Volume ${tv.volume}`,
    ]);
  };

  const setTvSource = (source: TvState['source'], appName?: string) => {
    triggerHaptic(Haptics.ImpactFeedbackStyle.Light);
    const backendInput = source === 'hdmi' ? 'hdmi1' : 'tv';
    const labels: Record<TvState['source'], string> = {
      streaming: appName || 'Streaming Apps',
      hdmi: 'HDMI 1 · Laptop Input',
      ambient: 'Ambient Art Gallery',
      cast: 'Mobile Screen Cast',
    };
    applyDeviceChange(
      setTv,
      tv,
      { ...tv, source, appName, power: true },
      'tv',
      { power: true, input: backendInput },
      ['TV Input', labels[source] || source]
    );
  };

  // Refrigerator / Minibar Controls
  const toggleFridgePower = () => {
    triggerHaptic(Haptics.ImpactFeedbackStyle.Medium);
    const nextPower = !fridge.power;
    applyDeviceChange(setFridge, fridge, { ...fridge, power: nextPower }, 'fridge', { power: nextPower }, [
      'Fridge',
      nextPower ? 'Fridge on' : 'Fridge off',
    ]);
  };

  const adjustFridgeTemp = (delta: number) => {
    triggerHaptic(Haptics.ImpactFeedbackStyle.Light);
    const nextTemp = Math.max(33, Math.min(48, fridge.temp + delta));
    applyDeviceChange(setFridge, fridge, { ...fridge, temp: nextTemp }, 'fridge', { setpoint: nextTemp, unit: 'F' });
  };

  const setFridgeMode = (mode: FridgeState['mode']) => {
    triggerHaptic(Haptics.ImpactFeedbackStyle.Light);
    const modeNames: Record<FridgeState['mode'], string> = {
      standard: 'Standard (38°F)',
      boost: 'Quick Chill (34°F)',
      wine: 'Wine (45°F)',
    };
    const tempTarget = mode === 'boost' ? 34 : mode === 'wine' ? 45 : 38;
    applyDeviceChange(setFridge, fridge, { ...fridge, mode, temp: tempTarget }, 'fridge', { mode }, [
      'Cooler Mode',
      modeNames[mode],
    ]);
  };

  // Lighting Advanced Controls
  const toggleLightPower = () => {
    triggerHaptic(Haptics.ImpactFeedbackStyle.Medium);
    const nextPower = !light.power;
    const target = findRoomDevice('light');
    const payload = target?.capabilities?.dimmable
      ? { on: nextPower, brightness: nextPower ? light.brightness : 0 }
      : { on: nextPower };
    applyDeviceChange(setLight, light, { ...light, power: nextPower }, 'light', payload, [
      'Lighting',
      nextPower ? 'Lights on' : 'Lights off',
    ]);
  };

  const setLightBrightness = (level: number) => {
    triggerHaptic(Haptics.ImpactFeedbackStyle.Light);
    const target = findRoomDevice('light');
    const payload = target?.capabilities?.dimmable
      ? { brightness: level, on: level > 0 }
      : { on: level > 0 };
    applyDeviceChange(setLight, light, { ...light, brightness: level, power: level > 0 }, 'light', payload, [
      'Dimmer Level',
      `${level}% brightness`,
    ]);
  };

  const toggleLightZone = async (zone: 'ceiling' | 'bedside' | 'bath') => {
    triggerHaptic(Haptics.ImpactFeedbackStyle.Light);
    const prev = light;
    const nextState = !prev.zones[zone];
    const next = { ...prev, zones: { ...prev.zones, [zone]: nextState } };
    const zoneNames: Record<string, string> = {
      ceiling: 'Ceiling Ambient',
      bedside: 'Bedside Reading',
      bath: 'Bathroom Vanity',
    };
    const zoneKeyword = zone === 'bath' ? 'bathroom' : zone;
    const zoneDevice = roomDevices.find(
      (d: any) => d.type === 'light' && d.name?.toLowerCase().includes(zoneKeyword)
    );
    const successToast: [string, string] = [zoneNames[zone] || zone, nextState ? 'On' : 'Off'];

    if (!zoneDevice) {
      await applyDeviceChange(setLight, prev, next, 'light', { on: nextState }, successToast);
      return;
    }
    setLight(next);
    const res = await guestApi.sendDeviceCommand(zoneDevice.id, { on: nextState }).catch(() => null);
    if (res?.success) {
      showToast(successToast[0], successToast[1], 'info');
    } else {
      setLight(prev);
      triggerNotificationHaptic(Haptics.NotificationFeedbackType.Error);
      showToast('Command Failed', res?.message || `Unable to reach ${zoneDevice.name || 'the light'}.`, 'alert');
    }
  };

  // Multipart feedback with photos (POST /guest/feedback)
  const submitFeedbackWithPhotos = async (
    rating: number,
    category: string,
    comment: string,
    photos?: string[],
    markAsIssue: boolean = false
  ): Promise<boolean> => {
    const formData = new FormData();
    formData.append('rating', String(rating));
    if (category) formData.append('category', category);
    if (comment) formData.append('comment', comment);
    formData.append('markAsIssue', markAsIssue ? 'true' : 'false');

    if (photos && photos.length > 0) {
      photos.forEach((photoUri, index) => {
        formData.append('photos', imagePart(photoUri, `photo_${index}.jpg`) as any);
      });
    }

    const res = await guestApi.submitFeedbackMultipart(formData);
    if (res.success) {
      showToast(
        markAsIssue ? 'Issue Logged with Photos' : 'Feedback Submitted',
        markAsIssue
          ? 'Photos and issue ticket received by maintenance.'
          : 'Thank you for your rating & photos.',
        'success'
      );
      return true;
    } else {
      const fallbackRes = await guestApi.submitFeedback({
        rating,
        category,
        comment,
        markAsIssue,
      });
      if (fallbackRes.success) {
        showToast('Feedback Submitted', 'Sent successfully to Guest Services.', 'success');
        return true;
      }
      triggerNotificationHaptic(Haptics.NotificationFeedbackType.Error);
      showToast(
        'Not Sent',
        fallbackRes.message || 'We couldn’t reach Guest Services. Your message is still in the form — please try again.',
        'alert'
      );
      return false;
    }
  };

  // Fetch hotel info (GET /guest/info) & sync server connectivity
  const fetchHotelInfo = async () => {
    try {
      const { online } = await guestApi.checkHealth();
      setBackendOnline(online);
    } catch {
      // ignore
    }
    const res = await guestApi.getHotelInfo();
    if (res.success && res.data) {
      setHotelInfo(res.data);
    }
  };

  const toBackendFan = (fan: ClimateState['fanSpeed']) => (fan === 'med' ? 'medium' : fan);
  const toBackendMode = (mode: ClimateState['mode']) => (mode === 'eco' ? 'auto' : mode);

  const toggleAcPower = () => {
    triggerHaptic(Haptics.ImpactFeedbackStyle.Medium);
    const nextPower = !(climate.power ?? true);
    applyDeviceChange(setClimate, climate, { ...climate, power: nextPower }, 'thermostat', { power: nextPower }, [
      'Air Conditioning',
      nextPower ? 'AC on' : 'AC on standby',
    ]);
  };

  const adjustTargetTemp = async (delta: number) => {
    triggerHaptic(Haptics.ImpactFeedbackStyle.Light);
    const newTarget = Math.max(62, Math.min(84, climate.targetTemp + delta));
    const newTargetC = Math.round(((newTarget - 32) * 5) / 9);
    const ok = await applyDeviceChange(setClimate, climate, { ...climate, targetTemp: newTarget }, 'thermostat', {
      setpoint: newTargetC,
      mode: toBackendMode(climate.mode),
      fan: toBackendFan(climate.fanSpeed),
    });
    if (ok) {
      guestApi
        .updatePreferences({ temperature: { setpoint: newTargetC, mode: toBackendMode(climate.mode) } }, true)
        .catch(() => { });
    }
  };

  const setClimateMode = (mode: ClimateState['mode']) => {
    triggerHaptic(Haptics.ImpactFeedbackStyle.Light);
    const tempC = Math.round(((climate.targetTemp - 32) * 5) / 9);
    applyDeviceChange(
      setClimate,
      climate,
      { ...climate, mode, ecoMode: mode === 'eco' ? true : climate.ecoMode },
      'thermostat',
      { mode: toBackendMode(mode), setpoint: tempC, fan: toBackendFan(climate.fanSpeed) }
    );
  };

  const setFanSpeed = (fanSpeed: ClimateState['fanSpeed']) => {
    triggerHaptic(Haptics.ImpactFeedbackStyle.Light);
    const tempC = Math.round(((climate.targetTemp - 32) * 5) / 9);
    applyDeviceChange(setClimate, climate, { ...climate, fanSpeed }, 'thermostat', {
      fan: toBackendFan(fanSpeed),
      mode: toBackendMode(climate.mode),
      setpoint: tempC,
    });
  };

  const toggleEcoMode = () => {
    triggerHaptic(Haptics.ImpactFeedbackStyle.Medium);
    setClimate((prev) => {
      const nextEco = !prev.ecoMode;
      showToast(
        nextEco ? 'Eco Comfort Enabled' : 'Standard Mode',
        nextEco
          ? 'Adaptive energy saving optimized around your schedule'
          : 'Maximum cooling performance active',
        'info'
      );
      return { ...prev, ecoMode: nextEco };
    });
  };

  const handleSetLighting = (scene: LightingPreset) => {
    triggerHaptic(Haptics.ImpactFeedbackStyle.Light);
    setLightingScene(scene);
    const sceneNames: Record<LightingPreset, string> = {
      relax: 'Relax & Warm Tone (2700K 40%)',
      evening: 'Evening Sunset Ambience',
      work: 'Executive Daylight Focus (4000K)',
      night: 'Midnight Low Guide Pathway',
      all_off: 'Master All Lighting Off',
    };

    // Actuate light device command
    const prevScene = lightingScene;
    const nextOn = scene !== 'all_off';
    applyDeviceChange(setLight, light, { ...light, power: nextOn }, 'light', { on: nextOn }, [
      'Lighting Scene',
      sceneNames[scene],
    ]).then((ok) => {
      if (!ok) setLightingScene(prevScene);
    });
  };

  const requestValet = async () => {
    triggerNotificationHaptic(Haptics.NotificationFeedbackType.Success);
    showToast('Valet Requested', 'Porter and valet desk notified for vehicle retrieval.', 'success');
    await guestApi.createRequest('maintenance', 'Valet & Luggage: Vehicle retrieval requested');
    await loadBackendData();
  };

  const cancelValet = () => {
    triggerHaptic(Haptics.ImpactFeedbackStyle.Medium);
    setValet((prev) => ({ ...prev, status: 'parked' }));
    showToast('Valet Cancelled', 'Vehicle remains parked in hotel garage.', 'info');
  };

  const addToCart = (item: MenuItem) => {
    triggerHaptic(Haptics.ImpactFeedbackStyle.Light);
    setCart((prev) => ({
      ...prev,
      [item.id]: (prev[item.id] || 0) + 1,
    }));
    showToast('Item Added', `${item.name} added to In-Room Dining tray.`, 'info');
  };

  const removeFromCart = (itemId: string) => {
    triggerHaptic(Haptics.ImpactFeedbackStyle.Light);
    setCart((prev) => {
      const copy = { ...prev };
      if (copy[itemId] > 1) {
        copy[itemId] -= 1;
      } else {
        delete copy[itemId];
      }
      return copy;
    });
  };

  const clearCart = () => {
    setCart({});
  };

  const sendChatMessage = async (text: string) => {
    if (!text.trim()) return;
    triggerHaptic(Haptics.ImpactFeedbackStyle.Light);
    const timeNow = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const guestMsg: ChatMessage = {
      id: `msg-${Date.now()}`,
      sender: 'guest',
      text: text.trim(),
      timestamp: timeNow,
    };
    setChatMessages((prev) => [...prev, guestMsg]);

    // Dispatch real service request to backend
    const res = await guestApi.createRequest('other', `[Concierge Chat] ${text.trim()}`);
    if (res.success) {
      triggerNotificationHaptic(Haptics.NotificationFeedbackType.Success);
      await loadBackendData();
    } else {
      showToast('Message Delivery Failed', res.message || 'Unable to reach front desk.', 'alert');
    }
  };

  const simulateNfcTap = () => {
    triggerHaptic(Haptics.ImpactFeedbackStyle.Heavy);
    showToast('NFC Tap Triggered', 'Validating digital key with door deadbolt...', 'info');
    unlockDoor();
  };

  return (
    <GuestStayContext.Provider
      value={{
        reservation,
        doorState,
        keyStatus,
        dndActive,
        climate,
        lightingScene,
        tv,
        fridge,
        light,
        requests,
        valet,
        cart,
        chatMessages,
        toast,
        unlockCountdown,
        backendOnline,
        isAuthenticated,
        isRestoringSession,
        sessionToken,
        apiBaseUrl,
        hasActiveRoom,
        cleaningRequested,
        roomDevices,
        isDeviceOnline,
        hotelInfo,
        unlockDoor,
        lockDoor,
        toggleDnd,
        toggleCleaningRequested,
        cancelRequest,
        sendDeviceCommand,
        submitFeedbackWithPhotos,
        fetchHotelInfo,
        adjustTargetTemp,
        setClimateMode,
        setFanSpeed,
        toggleAcPower,
        toggleEcoMode,
        setLightingScene: handleSetLighting,
        toggleLightPower,
        setLightBrightness,
        toggleLightZone,
        toggleTvPower,
        adjustTvVolume,
        toggleTvMute,
        setTvSource,
        toggleFridgePower,
        adjustFridgeTemp,
        setFridgeMode,
        requestHousekeeping,
        requestService,
        requestValet,
        cancelValet,
        addToCart,
        removeFromCart,
        clearCart,
        placeDiningOrder,
        sendChatMessage,
        showToast,
        dismissToast,
        simulateNfcTap,
        loginWithSession,
        loginWithCode,
        loginWithReference,
        loginWithQr,
        logout,
        stayHistory,
        registerGuest,
        account,
        uploadIdDocument,
        loginWithPassword,
        loginWithEmail,
        forgotPassword,
        resetPassword,
        fetchStayHistory,
        refreshStayData: loadBackendData,
        submitStayFeedback,
        reportRoomIssue,
        registerDeviceToken,
        setCustomApiUrl,
        linkBooking,
        isBiometricsSupported,
        isBiometricsEnabled,
        biometricTypeLabel,
        savedBiometricEmail,
        enableBiometrics,
        disableBiometrics,
        loginWithBiometrics,
        biometricOffer,
        dismissBiometricOffer,
      }}
    >
      {children}
    </GuestStayContext.Provider>
  );
};

export const useGuestStay = () => {
  const context = useContext(GuestStayContext);
  if (!context) {
    throw new Error('useGuestStay must be used within a GuestStayProvider');
  }
  return context;
};

