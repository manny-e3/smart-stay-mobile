import { Platform } from 'react-native';
import { File as ExpoFile } from 'expo-file-system';
import { PastStayItem } from '../types';

// Default API endpoint - configured via .env (EXPO_PUBLIC_API_URL) with fallback
export const DEFAULT_API_BASE =
  process.env.EXPO_PUBLIC_API_URL?.replace(/\/+$/, '') || 'https://smart-stay-api.onrender.com';
export const LOCAL_API_BASE = 'http://localhost:5000';
export const DEFAULT_LAN_IP = '192.168.1.127';
export const DEFAULT_PORT = '5000';

export const getDefaultApiBase = (): string => {
  return DEFAULT_API_BASE;
};

export interface GuestSessionResponse {
  token: string;
  expiresAt: string;
}

export interface GuestMeResponse {
  hotel: {
    id?: number;
    name: string;
    logoUrl?: string | null;
    primaryColor?: string;
    accentColor?: string;
    receptionPhone?: string | null;
    acMinTemp?: number;
    acMaxTemp?: number;
  };
  guest: {
    id?: number;
    firstName: string;
    lastName: string;
    email?: string;
    phone?: string;
    language?: string;
  };
  stay: {
    reference?: string | null;
    arrival?: string | null;
    departure?: string | null;
    checkedInAt?: string | null;
    adults?: number;
    children?: number;
  };
  room: {
    number: string;
    floor?: number;
    roomType?: string;
    imageUrl?: string | null;
    dnd?: boolean;
  };
  roomStatus?: {
    dnd: boolean;
    cleaningRequested?: boolean;
  };
  key?: {
    available: boolean;
    validUntil?: string;
  };
}

export interface GuestKeyItem {
  id: number;
  deviceId: number;
  roomId: number;
  status: string;
  doorName?: string;
  credential?: any;
  remoteUnlock?: boolean;
}

export interface GuestKeysResponse {
  methods?: {
    ble?: boolean;
    remote?: boolean;
  };
  validFrom?: string;
  validUntil?: string;
  keys?: GuestKeyItem[];
}

export interface GuestRequestItem {
  id: number | string;
  category: string;
  description?: string;
  priority?: string;
  status: string;
  preferredAt?: string | null;
  room?: {
    number: string;
  };
  createdAt: string;
  updatedAt?: string;
}

export interface FeedbackPayload {
  rating: number;
  category?: string;
  comment?: string;
  photos?: string[];
  markAsIssue?: boolean;
}


export interface SuiteCatalogItem {
  id: number;
  roomId?: number;
  roomNumber?: string;
  floor?: number | null;
  name: string;
  code: string;
  roomType: string;
  badge?: string;
  tagline: string;
  basePrice: number;
  // After the hotel's discount (same as basePrice when there is none)
  price?: number;
  discountPercent?: number;
  currency: string;
  sizeM2: number;
  maxOccupancy: number;
  bedType: string;
  view: string;
  imageUrl: string;
  images: string[];
  features: string[];
}

export type IdDocumentType = 'national_id' | 'passport' | 'drivers_license' | 'voters_card' | 'other';

export interface RegisterGuestInput {
  firstName: string;
  lastName: string;
  email: string;
  phone?: string;
  password: string;
  state: string;
  nationality: string;
  idType: IdDocumentType;
  idImageUri: string;
}

export interface DiningMenuItem {
  id: number;
  name: string;
  description: string;
  price: number;
  taxRate: number;
  categoryId: number | null;
  categoryName: string;
  section: 'food' | 'drinks';
  imageUrl: string | null;
  isAvailable: boolean;
}

export interface DiningMenu {
  currency: string;
  kitchen: { name: string; openingHours: string | null; isOpen: boolean };
  categories: { id: number; name: string; section: 'food' | 'drinks' }[];
  items: DiningMenuItem[];
}

export interface DiningOrder {
  id: number;
  orderNumber: string;
  status: 'sent_to_kitchen' | 'preparing' | 'on_the_way' | 'served' | 'completed' | 'voided';
  statusLabel: string;
  deliveryTime: string | null;
  notes: string;
  subtotal: number;
  tax: number;
  total: number;
  currency: string;
  chargedToRoom: boolean;
  canCancel: boolean;
  createdAt: string;
  items: { id: number; name: string; quantity: number; unitPrice: number; total: number; note: string }[];
}

export interface StoreItem {
  id: number;
  name: string;
  unit: string;
  category: string | null;
  maxQty: number;
}

export interface GuestAccount {
  id: number;
  firstName: string;
  lastName: string;
  email: string;
  phone?: string | null;
  state: string | null;
  nationality: string | null;
  idOnFile: boolean;
  idDocumentType: IdDocumentType | null;
}

/**
 * A local image (camera / library) as a multipart file part.
 *
 * Expo's fetch (the app's global fetch since SDK 52) can't send React Native's old
 * `{ uri, name, type }` parts ("Unsupported FormDataPart implementation"). It needs a part that
 * can hand over its bytes, so this reads the file through expo-file-system when the request is sent.
 */
export const imagePart = (uri: string, fallbackName = 'photo.jpg') => {
  const name = uri.split('/').pop()?.split('?')[0] || fallbackName;
  const ext = (/\.(\w+)$/.exec(name)?.[1] || 'jpg').toLowerCase();
  const type = ext === 'png' ? 'image/png' : ext === 'heic' || ext === 'heif' ? 'image/heic' : ext === 'webp' ? 'image/webp' : 'image/jpeg';
  return { name, type, bytes: () => new ExpoFile(uri).bytes() };
};

export interface PaymentProviderOption {
  id: 'paystack' | 'flutterwave';
  label: string;
  description: string;
}

export interface HotelSummary {
  id: number;
  name: string;
  slug: string;
  code: string;
}

export interface SuiteCatalogResponse {
  catalog: SuiteCatalogItem[];
  availableRoomsCount: number;
  currency: string;
  taxesPercent: number;
  checkInTime: string;
  checkOutTime: string;
  paymentOptions?: { providers: PaymentProviderOption[]; payAtHotel: boolean };
}

export interface BookingPayload {
  hotelId?: number;
  roomId?: number;
  roomType: string;
  arrival: string;
  departure: string;
  adults: number;
  children?: number;
  // Name and email come from the signed-in account
  guest?: {
    phone?: string;
    notes?: string;
  };
  specialRequests?: string;
  paymentMethod?: 'paystack' | 'flutterwave' | 'pay_at_hotel';
  returnUrl?: string;
}

export interface PaymentCheckout {
  paymentRequired: true;
  provider: 'paystack' | 'flutterwave';
  reference: string;
  authorizationUrl: string;
  accessCode: string;
  amount: number;
  currency: string;
}

export interface PaymentVerification {
  status: 'paid' | 'pending' | 'failed' | 'refunded';
  message?: string;
  booking?: BookingConfirmation;
}

export interface BookingConfirmation {
  stayId: number;
  reference: string;
  accessCode: string;
  qrToken: string;
  qrUrl: string;
  roomNumber?: string;
  floor?: number;
  roomId?: number;
  suiteName: string;
  roomType: string;
  arrival: string;
  departure: string;
  nights: number;
  ratePerNight: number;
  originalRate?: number;
  discountPercent?: number;
  discountAmount?: number;
  subtotal: number;
  taxes: number;
  totalAmount: number;
  currency: string;
  paymentMethod: string;
  cardLast4?: string | null;
  paymentStatus?: 'paid' | 'unpaid';
  paymentReference?: string | null;
  status: string;
  accessGranted?: boolean;
  token?: string;
  expiresAt?: string;
  digitalKeyCount?: number;
  guest: {
    firstName: string;
    lastName: string;
    email: string;
    phone?: string;
  };
}

export interface VoiceCommandResponse {
  action: string;
  speechReply: string;
  originalPrompt?: string;
  transcript?: string;
  executedDetails?: any;
}

export interface IssuePayload {
  category: string;
  description: string;
}

class GuestApiService {
  private baseUrl: string = getDefaultApiBase().replace(/\/+$/, '');
  private token: string | null = null;

  setBaseUrl(url: string) {
    this.baseUrl = url.trim().replace(/\/+$/, '');
  }

  getBaseUrl(): string {
    return this.baseUrl;
  }

  setToken(token: string | null) {
    this.token = token;
  }

  getToken(): string | null {
    return this.token;
  }

  private async request<T>(
    endpoint: string,
    options: RequestInit = {},
    fallbackEndpoint?: string
  ): Promise<{ success: boolean; data?: T; message?: string; code?: string }> {
    const headers: Record<string, string> = {
      Accept: 'application/json',
      ...(options.headers as Record<string, string>),
    };

    if (!(options.body instanceof FormData)) {
      headers['Content-Type'] = 'application/json';
    }

    if (this.token) {
      headers['Authorization'] = `Bearer ${this.token}`;
    }

    const executeFetch = async (baseUrlToUse: string, path: string) => {
      const url = `${baseUrlToUse}${path.startsWith('/') ? path : `/${path}`}`;
      const res = await fetch(url, {
        ...options,
        headers,
      });

      const json = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw {
          status: res.status,
          code: json.code || `HTTP_${res.status}`,
          message: json.message || `Request failed with status ${res.status}`,
          data: json.data,
        };
      }

      return json;
    };

    try {
      return await executeFetch(this.baseUrl, endpoint);
    } catch (err: any) {
      // If network failure on port 5000/6000, try companion port automatically
      if (!err.status && (this.baseUrl.includes(':5000') || this.baseUrl.includes(':6000'))) {
        const altBase = this.baseUrl.includes(':5000')
          ? this.baseUrl.replace(':5000', ':6000')
          : this.baseUrl.replace(':6000', ':5000');
        try {
          const res = await executeFetch(altBase, endpoint);
          this.baseUrl = altBase; // Auto-update to working port
          return res;
        } catch {
          // continue to fallback handling below
        }
      }

      // If primary endpoint returned 404 or failed and a fallback endpoint exists, try the fallback
      if (fallbackEndpoint && (err.status === 404 || !err.status)) {
        try {
          return await executeFetch(this.baseUrl, fallbackEndpoint);
        } catch (fallbackErr: any) {
          return {
            success: false,
            code: fallbackErr.code || 'REQUEST_FAILED',
            message: fallbackErr.message || `Cannot connect to ${this.baseUrl}. Check server IP or Wi-Fi.`,
          };
        }
      }

      return {
        success: false,
        code: err.code || 'REQUEST_FAILED',
        message: err.message || (err.status ? `Request failed (${err.status})` : `Cannot reach ${this.baseUrl}. Check network.`),
      };
    }
  }

  // 1d. POST /guest/register (Register guest account with password)
  // POST /guest/register — multipart with the onboarding ID photo
  async registerGuest(data: RegisterGuestInput): Promise<{ success: boolean; data?: any; message?: string; code?: string }> {
    const form = new FormData();
    form.append('firstName', data.firstName);
    form.append('lastName', data.lastName);
    form.append('email', data.email);
    if (data.phone) form.append('phone', data.phone);
    form.append('password', data.password);
    form.append('state', data.state);
    form.append('nationality', data.nationality);
    form.append('idType', data.idType);
    form.append('idDocument', imagePart(data.idImageUri) as any);
    const res = await this.request<any>('/guest/register', { method: 'POST', body: form });
    if (res.success && res.data?.session?.token) {
      this.setToken(res.data.session.token);
    }
    return res;
  }

  // GET /guest/account — profile, incl. whether an ID is on file
  async getAccount(): Promise<{ success: boolean; data?: GuestAccount; message?: string }> {
    return this.request('/guest/account', { method: 'GET' });
  }

  // POST /guest/account/id-document — add or replace the ID photo
  async uploadIdDocument(input: { idType: IdDocumentType; idImageUri: string; state?: string; nationality?: string }): Promise<{
    success: boolean;
    data?: GuestAccount;
    message?: string;
  }> {
    const form = new FormData();
    form.append('idType', input.idType);
    if (input.state) form.append('state', input.state);
    if (input.nationality) form.append('nationality', input.nationality);
    form.append('idDocument', imagePart(input.idImageUri) as any);
    return this.request('/guest/account/id-document', { method: 'POST', body: form });
  }

  // 1e. POST /guest/login (Login with email & password)
  async loginWithPassword(
    email: string,
    password: string
  ): Promise<{ success: boolean; data?: GuestSessionResponse; message?: string }> {
    const res = await this.request<GuestSessionResponse>(
      '/guest/login',
      {
        method: 'POST',
        body: JSON.stringify({ email: email.trim().toLowerCase(), password }),
      }
    );
    if (res.success && res.data?.token) {
      this.setToken(res.data.token);
    }
    return res;
  }

  // 1f. POST /guest/link-booking (Link a checked-in booking code or reference to current session)
  async linkBooking(data: {
    bookingCode?: string;
    reference?: string;
    lastName?: string;
    qrToken?: string;
    qrData?: string;
  }): Promise<{ success: boolean; data?: any; message?: string }> {
    return this.request('/guest/link-booking', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  // 1e-compat. POST /guest/login (Login with email & lastName)
  async loginWithEmail(
    email: string,
    lastName?: string
  ): Promise<{ success: boolean; data?: GuestSessionResponse; message?: string }> {
    const res = await this.request<GuestSessionResponse>(
      '/guest/login',
      {
        method: 'POST',
        body: JSON.stringify({ email: email.trim().toLowerCase(), lastName: lastName?.trim() || undefined }),
      }
    );
    if (res.success && res.data?.token) {
      this.setToken(res.data.token);
    }
    return res;
  }

  // 1f. POST /guest/forgot-password (Request 6-digit reset code via email)
  async forgotPassword(email: string): Promise<{ success: boolean; message?: string }> {
    return this.request(
      '/guest/forgot-password',
      {
        method: 'POST',
        body: JSON.stringify({ email: email.trim().toLowerCase() }),
      }
    );
  }

  // 1g. POST /guest/reset-password (Reset password with 6-digit code)
  async resetPassword(data: {
    email: string;
    code: string;
    newPassword: string;
  }): Promise<{ success: boolean; message?: string }> {
    return this.request(
      '/guest/reset-password',
      {
        method: 'POST',
        body: JSON.stringify({
          email: data.email.trim().toLowerCase(),
          code: data.code.trim(),
          newPassword: data.newPassword,
        }),
      }
    );
  }

  // 3b. GET /guest/history (Fetch all stays & rooms across past visits)
  async getStayHistory(): Promise<{ success: boolean; data?: PastStayItem[]; message?: string }> {
    return this.request<PastStayItem[]>('/guest/history', {
      method: 'GET',
    });
  }

  // 1. POST /guest/login (Guest login via room number + code OR reference + lastName)
  async createSession(credentials: {
    roomNumber?: string;
    code?: string;
    bookingCode?: string;
    reference?: string;
    lastName?: string;
    qrToken?: string;
  }): Promise<{ success: boolean; data?: GuestSessionResponse; message?: string; code?: string }> {
    let body: any = {};
    if (credentials.reference && credentials.lastName) {
      body = { reference: credentials.reference.trim(), lastName: credentials.lastName.trim() };
    } else if (credentials.bookingCode || credentials.code) {
      body = { bookingCode: (credentials.bookingCode || credentials.code)!.trim() };
    } else if (credentials.qrToken) {
      body = { qrToken: credentials.qrToken.trim() };
    }

    const res = await this.request<GuestSessionResponse>(
      '/guest/login',
      {
        method: 'POST',
        body: JSON.stringify(body),
      },
      '/guest/session'
    );

    if (res.success && res.data?.token) {
      this.setToken(res.data.token);
    }

    return res;
  }

  // 2. POST /guest/logout (Sign out of the mobile session)
  async deleteSession(): Promise<{ success: boolean; message?: string }> {
    const res = await this.request(
      '/guest/logout',
      {
        method: 'POST',
      },
      '/guest/session'
    );

    this.setToken(null);
    return res;
  }

  // 3. GET /guest/me (Fetch current stay information, suite number, and hotel amenities)
  async getMe(): Promise<{ success: boolean; data?: GuestMeResponse; message?: string }> {
    return this.request<GuestMeResponse>('/guest/me', {
      method: 'GET',
    });
  }

  // 4. GET /guest/key (Retrieve digital BLE/NFC/QR mobile keys)
  async getKeys(): Promise<{ success: boolean; data?: GuestKeysResponse | any[]; message?: string }> {
    return this.request<GuestKeysResponse | any[]>(
      '/guest/key',
      {
        method: 'GET',
      },
      '/guest/keys'
    );
  }

  // 5. POST /guest/key/unlock (Door unlock trigger from the guest's mobile phone)
  async unlock(deviceId?: number): Promise<{ success: boolean; data?: { deviceId: number; unlockedAt: string }; message?: string }> {
    return this.request<{ deviceId: number; unlockedAt: string }>(
      '/guest/key/unlock',
      {
        method: 'POST',
        body: JSON.stringify(deviceId ? { deviceId } : {}),
      },
      '/guest/unlock'
    );
  }

  // 6. PUT /guest/room-status (Toggle Do Not Disturb directly from the guest phone)
  async setDnd(on: boolean): Promise<{ success: boolean; data?: { dnd: boolean }; message?: string }> {
    return this.request<{ dnd: boolean }>(
      '/guest/room-status',
      {
        method: 'PUT',
        body: JSON.stringify({ dnd: on }),
      },
      '/guest/dnd'
    );
  }

  // 7. GET /guest/requests (List service requests submitted by the guest)
  // GET /guest/store-items — store items the hotel lets guests request
  async getStoreItems(): Promise<{ success: boolean; data?: StoreItem[]; message?: string }> {
    return this.request('/guest/store-items', { method: 'GET' });
  }

  // Room service: the hotel's food & drinks menu. Orders go on the room bill and to the kitchen.
  async getDiningMenu(): Promise<{ success: boolean; data?: DiningMenu; message?: string }> {
    return this.request<DiningMenu>('/guest/dining/menu', { method: 'GET' });
  }

  async getDiningOrders(): Promise<{ success: boolean; data?: DiningOrder[]; message?: string }> {
    return this.request<DiningOrder[]>('/guest/dining/orders', { method: 'GET' });
  }

  async placeDiningOrder(body: {
    items: { menuItemId: number; quantity: number; note?: string }[];
    notes?: string;
    deliveryTime?: string;
  }): Promise<{ success: boolean; data?: DiningOrder; message?: string }> {
    return this.request<DiningOrder>('/guest/dining/orders', { method: 'POST', body: JSON.stringify(body) });
  }

  async cancelDiningOrder(id: number): Promise<{ success: boolean; data?: DiningOrder; message?: string }> {
    return this.request<DiningOrder>(`/guest/dining/orders/${id}/cancel`, { method: 'POST' });
  }

  /** Photos uploaded in the admin are stored as /uploads/... on the API server. */
  resolveMediaUrl(url?: string | null): string | null {
    if (!url) return null;
    if (/^https?:\/\//i.test(url)) return url;
    return `${this.baseUrl}${url.startsWith('/') ? url : `/${url}`}`;
  }

  // POST /guest/item-requests
  async requestStoreItems(items: { itemId: number; quantity: number }[], note?: string): Promise<{
    success: boolean;
    data?: any;
    message?: string;
  }> {
    return this.request('/guest/item-requests', { method: 'POST', body: JSON.stringify({ items, note: note || undefined }) });
  }

  async getRequests(): Promise<{ success: boolean; data?: GuestRequestItem[]; message?: string }> {
    return this.request<GuestRequestItem[]>('/guest/requests', {
      method: 'GET',
    });
  }

  // 8. POST /guest/requests (Submit a new guest request: towels, room service, housekeeping)
  async createRequest(
    category: 'housekeeping' | 'amenities' | 'maintenance' | 'food' | 'laundry' | 'other',
    description?: string,
    preferredAt?: Date
  ): Promise<{ success: boolean; data?: any; message?: string }> {
    return this.request(
      '/guest/requests',
      {
        method: 'POST',
        body: JSON.stringify({
          category,
          description: description || '',
          preferredAt: preferredAt ? preferredAt.toISOString() : undefined,
        }),
      }
    );
  }

  // 9. POST /guest/feedback (Submit guest stay ratings and reviews)
  async submitFeedback(payload: FeedbackPayload): Promise<{ success: boolean; data?: { id: number }; message?: string }> {
    return this.request<{ id: number }>('/guest/feedback', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  // 10. POST /guest/issues (Report an in-room hardware or maintenance issue)
  async reportIssue(payload: IssuePayload): Promise<{ success: boolean; data?: { id: number; status?: string }; message?: string }> {
    return this.request<{ id: number; status?: string }>(
      '/guest/feedback',
      {
        method: 'POST',
        body: JSON.stringify({
          rating: 1,
          category: payload.category,
          comment: payload.description,
          markAsIssue: true,
        }),
      },
      '/guest/issues'
    );
  }

  // 11. PUT /guest/push-token (Register device token for push notifications)
  async registerDevice(
    pushToken: string,
    platform: 'ios' | 'android' | 'web' = (Platform.OS as any) || 'android'
  ): Promise<{ success: boolean; message?: string }> {
    return this.request(
      '/guest/push-token',
      {
        method: 'PUT',
        body: JSON.stringify({ pushToken, platform }),
      },
      '/guest/devices'
    );
  }

  // GET /guest/info (Public help and welcome info: reception phone, FAQs, privacy notice)
  async getHotelInfo(): Promise<{
    success: boolean;
    data?: {
      hotelName: string;
      receptionPhone: string | null;
      faqs: { question: string; answer: string }[];
      privacyNotice: string | null;
      quickLinks: { title: string; url: string; icon?: string }[];
    };
    message?: string;
  }> {
    return this.request('/guest/info', {
      method: 'GET',
    });
  }

  // GET /guest/devices (Fetch room smart devices & eco status)
  async getRoomDevices(): Promise<{
    success: boolean;
    data?: {
      eco: { active: boolean; since?: string | null; setpoint?: number | null };
      devices: {
        id: number;
        type: 'lock' | 'thermostat' | 'light' | 'curtain' | 'tv' | 'speaker' | 'sensor' | 'meter' | 'other';
        name: string;
        capabilities?: any;
        state?: any;
        eco?: boolean;
        online?: boolean;
        lastSeenAt?: string | null;
      }[];
    };
    message?: string;
  }> {
    return this.request('/guest/devices', {
      method: 'GET',
    });
  }

  // POST /guest/devices/:id/command (Direct device actuation: light on/dim, AC setpoint, curtain open/close, TV)
  async sendDeviceCommand(
    deviceId: number | string,
    command: Record<string, any>
  ): Promise<{ success: boolean; data?: any; message?: string }> {
    return this.request(`/guest/devices/${deviceId}/command`, {
      method: 'POST',
      body: JSON.stringify(command),
    });
  }

  // GET /guest/requests/:id (Request detail and status timeline)
  async getRequestDetail(requestId: number | string): Promise<{ success: boolean; data?: any; message?: string }> {
    return this.request(`/guest/requests/${requestId}`, {
      method: 'GET',
    });
  }

  // POST /guest/requests/:id/cancel (Cancel an active guest request)
  async cancelGuestRequest(requestId: number | string): Promise<{ success: boolean; data?: any; message?: string }> {
    return this.request(`/guest/requests/${requestId}/cancel`, {
      method: 'POST',
    });
  }

  // PUT /guest/room-status (Toggle room cleaning request with optional note)
  async setCleaningRequested(
    cleaningRequested: boolean,
    note?: string
  ): Promise<{ success: boolean; data?: { dnd: boolean; cleaningRequested: boolean }; message?: string }> {
    return this.request<{ dnd: boolean; cleaningRequested: boolean }>(
      '/guest/room-status',
      {
        method: 'PUT',
        body: JSON.stringify({ cleaningRequested, note: note || undefined }),
      }
    );
  }

  // POST /guest/feedback (Multipart feedback with photo uploads)
  async submitFeedbackMultipart(formData: FormData): Promise<{ success: boolean; data?: { id: number; photos?: string[]; markedAsIssue?: boolean }; message?: string }> {
    return this.request(
      '/guest/feedback',
      {
        method: 'POST',
        body: formData,
      }
    );
  }

  // GET /guest/preferences
  async getPreferences(): Promise<{ success: boolean; data?: any; message?: string }> {
    return this.request('/guest/preferences', {
      method: 'GET',
    });
  }

  // PUT /guest/preferences
  async updatePreferences(preferences: any, applyNow: boolean = false): Promise<{ success: boolean; data?: any; message?: string }> {
    return this.request('/guest/preferences', {
      method: 'PUT',
      body: JSON.stringify({ preferences, applyNow }),
    });
  }

  // AI Concierge Chat: POST /guest/ai/guest-chat
  async sendAiConciergeChat(
    message: string,
    roomId?: string,
    guestName?: string
  ): Promise<{
    success: boolean;
    data?: { reply: string; actionTaken?: string };
    message?: string;
  }> {
    return this.request('/guest/ai/guest-chat', {
      method: 'POST',
      body: JSON.stringify({ message, roomId, guestName }),
    });
  }


  // Public Hotels Directory
  async getHotels(q?: string): Promise<{
    success: boolean;
    data?: HotelSummary[];
    message?: string;
  }> {
    const query = q ? `?q=${encodeURIComponent(q)}` : '';
    return this.request(`/guest/hotels${query}`, { method: 'GET' });
  }

  // Suite Catalog (Item 7: In-App Booking Engine) - returns ALL available rooms for the hotel & dates
  async getRoomCatalog(hotelId?: number, arrival?: string, departure?: string): Promise<{
    success: boolean;
    data?: SuiteCatalogResponse;
    message?: string;
  }> {
    const params = new URLSearchParams();
    if (hotelId) params.set('hotelId', String(hotelId));
    if (arrival) params.set('arrival', arrival);
    if (departure) params.set('departure', departure);
    const qs = params.toString();
    return this.request(`/guest/rooms/catalog${qs ? `?${qs}` : ''}`, { method: 'GET' });
  }

  // Create Stay Booking (Item 7: In-App Booking Engine)
  // pay_at_hotel → BookingConfirmation; paystack → PaymentCheckout (booking is created after payment)
  async createBooking(payload: BookingPayload): Promise<{
    success: boolean;
    data?: BookingConfirmation & Partial<PaymentCheckout>;
    message?: string;
  }> {
    return this.request('/guest/bookings', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  // Confirms a Paystack payment; creates the booking on the first successful call
  async verifyPayment(reference: string): Promise<{
    success: boolean;
    data?: PaymentVerification;
    message?: string;
  }> {
    return this.request('/guest/payments/verify', {
      method: 'POST',
      body: JSON.stringify({ reference }),
    });
  }

  // My Member Bookings (Item 7: Reservation History)
  async getMyBookings(): Promise<{
    success: boolean;
    data?: any[];
    message?: string;
  }> {
    return this.request('/guest/bookings/my', { method: 'GET' });
  }

  // Google Assistant / Voice Command (Item 6: Voice Control)
  async sendVoiceCommand(speechText: string): Promise<{
    success: boolean;
    data?: VoiceCommandResponse;
    message?: string;
  }> {
    return this.request('/guest/assistant/command', {
      method: 'POST',
      body: JSON.stringify({ speechText }),
    });
  }

  // Upload recorded voice clip for server transcription + command execution
  async sendVoiceAudio(
    uri: string,
    mimeType: string = 'audio/mp4'
  ): Promise<{
    success: boolean;
    data?: VoiceCommandResponse;
    message?: string;
    code?: string;
  }> {
    const ext = uri.split('.').pop()?.toLowerCase().split('?')[0];
    const inferredMime =
      ext === 'm4a' || ext === 'mp4'
        ? 'audio/mp4'
        : ext === 'aac'
        ? 'audio/aac'
        : ext === 'wav'
        ? 'audio/wav'
        : ext === 'webm'
        ? 'audio/webm'
        : ext === 'mp3'
        ? 'audio/mpeg'
        : ext === '3gp'
        ? 'audio/3gpp'
        : mimeType;

    let audioBase64 = '';
    if (Platform.OS === 'web') {
      const fileRes = await fetch(uri);
      const blob = await fileRes.blob();
      audioBase64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => {
          const result = typeof reader.result === 'string' ? reader.result : '';
          resolve(result.split(',')[1] || '');
        };
        reader.onerror = () => reject(new Error('Failed to read recorded audio'));
        reader.readAsDataURL(blob);
      });
    } else {
      const normalizedUri = uri.startsWith('file://') || uri.startsWith('content://') ? uri : `file://${uri}`;
      audioBase64 = await new ExpoFile(normalizedUri).base64();
    }

    if (!audioBase64 || audioBase64.length < 100) {
      return {
        success: false,
        code: 'EMPTY_AUDIO',
        message: 'Recording was empty or too short. Please speak clearly and try again.',
      };
    }

    return this.request('/guest/assistant/audio', {
      method: 'POST',
      body: JSON.stringify({
        audioBase64,
        mimeType: inferredMime,
      }),
    });
  }

  // Health check to verify connection to backend
  async checkHealth(): Promise<{ online: boolean; latencyMs?: number }> {
    const start = Date.now();
    try {
      const res = await fetch(`${this.baseUrl}/health`, { method: 'GET' });
      const json = await res.json().catch(() => ({}));
      return { online: res.ok && json.success === true, latencyMs: Date.now() - start };
    } catch {
      return { online: false };
    }
  }
}

export const guestApi = new GuestApiService();

