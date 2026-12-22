import React, { useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  TextInputProps,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  Linking,
  Modal,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useGuestStay } from '../context/GuestStayContext';
import { fontFamilies } from '../theme/typography';
import { QrScannerModal } from '../components/QrScannerModal';
import { IdDocumentPicker } from '../components/IdDocumentPicker';
import { IdDocumentType } from '../services/guestApi';
import { BrandLogo } from '../components/BrandLogo';

type Mode = 'login' | 'register' | 'identity' | 'forgot' | 'reset';
type TextInputHandle = React.ComponentRef<typeof TextInput>;

const NAVY = '#0B1F3A';
const GOLD = '#FED255';
const INK = '#0F172A';
const MUTED = '#64748B';
const LINE = '#E2E8F0';

interface WelcomeScreenProps {
  onOpenBookStay?: () => void;
}

/* ------------------------------------------------------------------ */
/* Small form field                                                    */
/* ------------------------------------------------------------------ */
interface FieldProps extends TextInputProps {
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  secureToggle?: boolean;
  inputRef?: React.Ref<TextInputHandle>;
}

const Field: React.FC<FieldProps> = ({
  label,
  icon,
  secureToggle,
  inputRef,
  style,
  onFocus,
  onBlur,
  secureTextEntry,
  ...rest
}) => {
  const [focused, setFocused] = useState(false);
  const [hidden, setHidden] = useState(true);
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <View style={[styles.inputBox, focused && styles.inputBoxFocused]}>
        <Ionicons name={icon} size={18} color={focused ? NAVY : '#94A3B8'} />
        <TextInput
          {...rest}
          ref={inputRef}
          style={[styles.input, style]}
          placeholderTextColor="#94A3B8"
          accessibilityLabel={label}
          secureTextEntry={secureToggle ? hidden : secureTextEntry}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
        />
        {secureToggle && (
          <TouchableOpacity
            onPress={() => setHidden((h) => !h)}
            style={styles.eyeBtn}
            accessibilityRole="button"
            accessibilityLabel={hidden ? 'Show password' : 'Hide password'}
          >
            <Ionicons name={hidden ? 'eye-outline' : 'eye-off-outline'} size={20} color={MUTED} />
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
};

/* ------------------------------------------------------------------ */
/* Screen                                                              */
/* ------------------------------------------------------------------ */
export const WelcomeScreen: React.FC<WelcomeScreenProps> = ({ onOpenBookStay }) => {
  const {
    loginWithPassword,
    registerGuest,
    forgotPassword,
    resetPassword,
    loginWithQr,
    showToast,
    hotelInfo,
    fetchHotelInfo,
    apiBaseUrl,
    setCustomApiUrl,
    isBiometricsEnabled,
    biometricTypeLabel,
    savedBiometricEmail,
    loginWithBiometrics,
  } = useGuestStay();
  const insets = useSafeAreaInsets();

  const [mode, setMode] = useState<Mode>('login');
  const [busy, setBusy] = useState(false);
  const [bioBusy, setBioBusy] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);

  // Form values
  const [email, setEmail] = useState(savedBiometricEmail || '');
  const [password, setPassword] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [regState, setRegState] = useState('');
  const [nationality, setNationality] = useState('Nigerian');
  const [idType, setIdType] = useState<IdDocumentType>('national_id');
  const [idImage, setIdImage] = useState<string | null>(null);
  const [resetCode, setResetCode] = useState('');

  // Dev-only server settings (long-press the logo)
  const [serverOpen, setServerOpen] = useState(false);
  const [serverUrl, setServerUrl] = useState('');

  const passwordRef = useRef<TextInputHandle>(null);
  const lastNameRef = useRef<TextInputHandle>(null);
  const emailRef = useRef<TextInputHandle>(null);
  const regPasswordRef = useRef<TextInputHandle>(null);
  const nationalityRef = useRef<TextInputHandle>(null);
  const newPasswordRef = useRef<TextInputHandle>(null);

  const goTo = (next: Mode) => {
    setPassword('');
    setMode(next);
  };

  /* ---------------- actions ---------------- */
  const run = async (fn: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    try {
      await fn();
    } finally {
      setBusy(false);
    }
  };

  const handleLogin = () =>
    run(async () => {
      if (!email.trim() || !password) {
        showToast('Almost there', 'Enter your email and password.', 'alert');
        return;
      }
      await loginWithPassword(email.trim(), password);
    });

  // Registration step 1: name, email, password
  const handleContinue = () => {
    if (!firstName.trim() || !lastName.trim() || !email.trim()) {
      showToast('Almost there', 'Enter your name and email.', 'alert');
      return;
    }
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      showToast('Check your email', 'That email address doesn’t look right.', 'alert');
      return;
    }
    if (password.length < 6) {
      showToast('Password too short', 'Use at least 6 characters.', 'alert');
      return;
    }
    setMode('identity');
  };

  // Registration step 2: state, nationality and ID photo, then create the account
  const handleRegister = () =>
    run(async () => {
      if (!regState.trim() || !nationality.trim()) {
        showToast('Almost there', 'Enter your state and nationality.', 'alert');
        return;
      }
      if (!idImage) {
        showToast('ID needed', 'Take or upload a photo of your ID to continue.', 'alert');
        return;
      }
      const res = await registerGuest({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        email: email.trim(),
        password,
        state: regState.trim(),
        nationality: nationality.trim(),
        idType,
        idImageUri: idImage,
      });
      // If no session came back (or the email already exists) send them to sign in
      if (res.success || res.code === 'EMAIL_EXISTS') goTo('login');
    });

  const handleSendCode = () =>
    run(async () => {
      if (!email.trim()) {
        showToast('Almost there', 'Enter the email on your account.', 'alert');
        return;
      }
      const res = await forgotPassword(email.trim());
      if (res.success) goTo('reset');
    });

  const handleReset = () =>
    run(async () => {
      if (!resetCode.trim()) {
        showToast('Almost there', 'Enter the code from your email.', 'alert');
        return;
      }
      if (password.length < 6) {
        showToast('Password too short', 'Use at least 6 characters.', 'alert');
        return;
      }
      const res = await resetPassword({ email: email.trim(), code: resetCode.trim(), newPassword: password });
      if (res.success) {
        setResetCode('');
        goTo('login');
      }
    });

  const handleBiometric = async () => {
    setBioBusy(true);
    try {
      await loginWithBiometrics();
    } finally {
      setBioBusy(false);
    }
  };

  const callReception = () => {
    const phone = hotelInfo?.receptionPhone;
    if (!phone) return;
    Linking.openURL(`tel:${phone.replace(/[^+\d]/g, '')}`).catch(() =>
      showToast('Reception', phone, 'info')
    );
  };

  /* ---------------- copy per mode ---------------- */
  const copy: Record<Mode, { title: string; sub: string; cta: string; onSubmit: () => void }> = {
    login: { title: 'Sign in', sub: 'Your room key and controls, in one place.', cta: 'Sign in', onSubmit: handleLogin },
    register: { title: 'Create account', sub: 'Step 1 of 2 · Your details', cta: 'Continue', onSubmit: handleContinue },
    identity: { title: 'Verify your identity', sub: 'Step 2 of 2 · Needed once before you can book.', cta: 'Create account', onSubmit: handleRegister },
    forgot: { title: 'Reset password', sub: 'We’ll email you a code.', cta: 'Send code', onSubmit: handleSendCode },
    reset: { title: 'Choose a new password', sub: `Enter the code sent to ${email.trim() || 'your email'}.`, cta: 'Save password', onSubmit: handleReset },
  };
  const c = copy[mode];
  const showBiometric = mode === 'login' && isBiometricsEnabled;

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 24 }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        bounces={false}
      >
        {/* ---------- Brand header ---------- */}
        <View style={styles.header}>
          <View style={styles.glowA} />
          <View style={styles.glowB} />
          <TouchableOpacity
            activeOpacity={1}
            delayLongPress={800}
            onLongPress={() => {
              if (!__DEV__) return;
              setServerUrl(apiBaseUrl);
              setServerOpen(true);
            }}
            style={styles.logo}
            accessibilityLabel="SmartStay"
          >
            <BrandLogo height={44} />
          </TouchableOpacity>
          {!!hotelInfo?.hotelName && <Text style={styles.hotel}>{hotelInfo.hotelName}</Text>}
        </View>

        {/* ---------- Form panel ---------- */}
        <View style={styles.panel}>
          {(mode === 'forgot' || mode === 'reset' || mode === 'identity') && (
            <TouchableOpacity
              style={styles.backLink}
              onPress={() => (mode === 'identity' ? setMode('register') : goTo('login'))}
              accessibilityRole="button"
              hitSlop={10}
            >
              <Ionicons name="arrow-back" size={18} color={NAVY} />
              <Text style={styles.backLinkText}>{mode === 'identity' ? 'Back' : 'Back to sign in'}</Text>
            </TouchableOpacity>
          )}

          <Text style={styles.title}>{c.title}</Text>
          <Text style={styles.sub}>{c.sub}</Text>

          {mode === 'register' && (
            <View style={styles.row}>
              <View style={{ flex: 1 }}>
                <Field
                  label="First name"
                  icon="person-outline"
                  value={firstName}
                  onChangeText={setFirstName}
                  autoComplete="given-name"
                  textContentType="givenName"
                  returnKeyType="next"
                  onSubmitEditing={() => lastNameRef.current?.focus()}
                  submitBehavior="submit"
                />
              </View>
              <View style={{ flex: 1 }}>
                <Field
                  inputRef={lastNameRef}
                  label="Last name"
                  icon="person-outline"
                  value={lastName}
                  onChangeText={setLastName}
                  autoComplete="family-name"
                  textContentType="familyName"
                  returnKeyType="next"
                  onSubmitEditing={() => emailRef.current?.focus()}
                  submitBehavior="submit"
                />
              </View>
            </View>
          )}

          {mode !== 'reset' && (
            <Field
              inputRef={emailRef}
              label="Email"
              icon="mail-outline"
              placeholder="you@example.com"
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              autoComplete="email"
              textContentType="emailAddress"
              returnKeyType={mode === 'forgot' ? 'send' : 'next'}
              onSubmitEditing={() => {
                if (mode === 'forgot') handleSendCode();
                else if (mode === 'login') passwordRef.current?.focus();
                else regPasswordRef.current?.focus();
              }}
              submitBehavior={mode === 'forgot' ? 'blurAndSubmit' : 'submit'}
            />
          )}

          {mode === 'login' && (
            <>
              <Field
                inputRef={passwordRef}
                label="Password"
                icon="lock-closed-outline"
                value={password}
                onChangeText={setPassword}
                secureToggle
                autoComplete="current-password"
                textContentType="password"
                returnKeyType="go"
                onSubmitEditing={handleLogin}
              />
              <TouchableOpacity
                style={styles.forgot}
                onPress={() => goTo('forgot')}
                accessibilityRole="button"
                hitSlop={8}
              >
                <Text style={styles.forgotText}>Forgot password?</Text>
              </TouchableOpacity>
            </>
          )}

          {mode === 'register' && (
            <Field
              inputRef={regPasswordRef}
              label="Password"
              icon="lock-closed-outline"
              placeholder="At least 6 characters"
              value={password}
              onChangeText={setPassword}
              secureToggle
              autoComplete="new-password"
              textContentType="newPassword"
              returnKeyType="next"
              onSubmitEditing={handleContinue}
            />
          )}

          {mode === 'identity' && (
            <>
              <View style={styles.row}>
                <View style={{ flex: 1 }}>
                  <Field
                    label="State"
                    icon="map-outline"
                    placeholder="e.g. Lagos"
                    value={regState}
                    onChangeText={setRegState}
                    autoComplete="address-line1"
                    textContentType="addressState"
                    returnKeyType="next"
                    onSubmitEditing={() => nationalityRef.current?.focus()}
                    submitBehavior="submit"
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Field
                    inputRef={nationalityRef}
                    label="Nationality"
                    icon="flag-outline"
                    placeholder="e.g. Nigerian"
                    value={nationality}
                    onChangeText={setNationality}
                    autoComplete="country"
                    textContentType="countryName"
                    returnKeyType="done"
                  />
                </View>
              </View>
              <IdDocumentPicker idType={idType} onChangeType={setIdType} imageUri={idImage} onChangeImage={setIdImage} />
              <View style={{ height: 8 }} />
            </>
          )}

          {mode === 'reset' && (
            <>
              <Field
                label="Code"
                icon="keypad-outline"
                placeholder="6-digit code"
                value={resetCode}
                onChangeText={setResetCode}
                keyboardType="number-pad"
                autoComplete="one-time-code"
                textContentType="oneTimeCode"
                maxLength={10}
                returnKeyType="next"
                onSubmitEditing={() => newPasswordRef.current?.focus()}
                submitBehavior="submit"
              />
              <Field
                inputRef={newPasswordRef}
                label="New password"
                icon="lock-closed-outline"
                placeholder="At least 6 characters"
                value={password}
                onChangeText={setPassword}
                secureToggle
                autoComplete="new-password"
                textContentType="newPassword"
                returnKeyType="go"
                onSubmitEditing={handleReset}
              />
            </>
          )}

          {/* Primary action (+ biometric shortcut on sign in) */}
          <View style={styles.ctaRow}>
            <TouchableOpacity
              style={[styles.cta, busy && styles.ctaBusy]}
              onPress={c.onSubmit}
              disabled={busy}
              activeOpacity={0.88}
              accessibilityRole="button"
            >
              {busy ? <ActivityIndicator color={GOLD} /> : <Text style={styles.ctaText}>{c.cta}</Text>}
            </TouchableOpacity>
            {showBiometric && (
              <TouchableOpacity
                style={styles.bioBtn}
                onPress={handleBiometric}
                disabled={bioBusy || busy}
                accessibilityRole="button"
                accessibilityLabel={`Sign in with ${biometricTypeLabel}`}
              >
                {bioBusy ? (
                  <ActivityIndicator color={NAVY} />
                ) : (
                  <Ionicons
                    name={biometricTypeLabel.toLowerCase().includes('face') ? 'scan-outline' : 'finger-print'}
                    size={24}
                    color={NAVY}
                  />
                )}
              </TouchableOpacity>
            )}
          </View>

          {/* Mode switch */}
          {mode === 'login' && (
            <View style={styles.switchRow}>
              <Text style={styles.switchText}>New here?</Text>
              <TouchableOpacity onPress={() => goTo('register')} hitSlop={8} accessibilityRole="button">
                <Text style={styles.switchLink}>Create an account</Text>
              </TouchableOpacity>
            </View>
          )}
          {mode === 'register' && (
            <View style={styles.switchRow}>
              <Text style={styles.switchText}>Already have an account?</Text>
              <TouchableOpacity onPress={() => goTo('login')} hitSlop={8} accessibilityRole="button">
                <Text style={styles.switchLink}>Sign in</Text>
              </TouchableOpacity>
            </View>
          )}

          {/* Other ways in */}
          {(mode === 'login' || mode === 'register') && (
            <>
              <View style={styles.divider}>
                <View style={styles.dividerLine} />
                <Text style={styles.dividerText}>or</Text>
                <View style={styles.dividerLine} />
              </View>
              <View style={styles.altRow}>
                <TouchableOpacity
                  style={styles.altBtn}
                  onPress={() => setScannerOpen(true)}
                  accessibilityRole="button"
                >
                  <Ionicons name="qr-code-outline" size={18} color={NAVY} />
                  <Text style={styles.altText}>Scan QR pass</Text>
                </TouchableOpacity>
                {onOpenBookStay && (
                  <TouchableOpacity style={styles.altBtn} onPress={onOpenBookStay} accessibilityRole="button">
                    <Ionicons name="bed-outline" size={18} color={NAVY} />
                    <Text style={styles.altText}>Book a room</Text>
                  </TouchableOpacity>
                )}
              </View>
            </>
          )}

          {!!hotelInfo?.receptionPhone && (
            <TouchableOpacity style={styles.help} onPress={callReception} accessibilityRole="button">
              <Text style={styles.helpText}>
                Need help? <Text style={styles.helpLink}>Call reception</Text>
              </Text>
            </TouchableOpacity>
          )}
        </View>
      </ScrollView>

      <QrScannerModal
        visible={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onScan={(data) => loginWithQr(data)}
      />

      {/* Dev-only: point the app at another API server */}
      {__DEV__ && (
        <Modal visible={serverOpen} transparent animationType="fade" onRequestClose={() => setServerOpen(false)}>
          <View style={styles.devOverlay}>
            <View style={styles.devCard}>
              <Text style={styles.devTitle}>API server (dev)</Text>
              <TextInput
                style={styles.devInput}
                value={serverUrl}
                onChangeText={setServerUrl}
                autoCapitalize="none"
                autoCorrect={false}
                placeholder="http://192.168.1.10:5000"
                placeholderTextColor="#94A3B8"
              />
              <View style={styles.devRow}>
                <TouchableOpacity style={styles.devGhost} onPress={() => setServerOpen(false)}>
                  <Text style={styles.devGhostText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.devSave}
                  onPress={() => {
                    if (serverUrl.trim()) {
                      setCustomApiUrl(serverUrl.trim());
                      fetchHotelInfo();
                    }
                    setServerOpen(false);
                  }}
                >
                  <Text style={styles.devSaveText}>Save</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>
      )}
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: NAVY,
  },
  scroll: {
    flexGrow: 1,
  },

  /* header */
  header: {
    alignItems: 'center',
    paddingTop: 36,
    paddingBottom: 48,
    overflow: 'hidden',
  },
  glowA: {
    position: 'absolute',
    width: 260,
    height: 260,
    borderRadius: 130,
    backgroundColor: 'rgba(254,210,85,0.08)',
    top: -120,
    right: -80,
  },
  glowB: {
    position: 'absolute',
    width: 200,
    height: 200,
    borderRadius: 100,
    backgroundColor: 'rgba(255,255,255,0.04)',
    bottom: -90,
    left: -60,
  },
  logo: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    paddingHorizontal: 16,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  hotel: {
    fontFamily: fontFamilies.medium,
    fontSize: 13,
    color: '#94A3B8',
    marginTop: 4,
  },

  /* panel */
  panel: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 24,
    paddingTop: 28,
  },
  backLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    marginBottom: 16,
  },
  backLinkText: {
    fontFamily: fontFamilies.semiBold,
    fontSize: 14,
    color: NAVY,
  },
  title: {
    fontFamily: fontFamilies.bold,
    fontSize: 26,
    color: INK,
    letterSpacing: -0.4,
  },
  sub: {
    fontFamily: fontFamilies.regular,
    fontSize: 14,
    color: MUTED,
    marginTop: 4,
    marginBottom: 22,
  },
  row: {
    flexDirection: 'row',
    gap: 12,
  },

  /* field */
  field: {
    marginBottom: 14,
  },
  fieldLabel: {
    fontFamily: fontFamilies.semiBold,
    fontSize: 13,
    color: '#334155',
    marginBottom: 6,
  },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 52,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: LINE,
    backgroundColor: '#F8FAFC',
    paddingLeft: 14,
  },
  inputBoxFocused: {
    borderColor: NAVY,
    backgroundColor: '#FFFFFF',
  },
  input: {
    flex: 1,
    height: '100%',
    fontFamily: fontFamilies.medium,
    fontSize: 15,
    color: INK,
    paddingRight: 14,
  },
  eyeBtn: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  forgot: {
    alignSelf: 'flex-end',
    marginTop: -4,
    marginBottom: 4,
    paddingVertical: 6,
  },
  forgotText: {
    fontFamily: fontFamilies.semiBold,
    fontSize: 13,
    color: NAVY,
  },

  /* CTA */
  ctaRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 10,
  },
  cta: {
    flex: 1,
    height: 54,
    borderRadius: 14,
    backgroundColor: NAVY,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaBusy: {
    opacity: 0.85,
  },
  ctaText: {
    fontFamily: fontFamilies.bold,
    fontSize: 16,
    color: '#FFFFFF',
  },
  bioBtn: {
    width: 54,
    height: 54,
    borderRadius: 14,
    backgroundColor: '#FEF6D8',
    borderWidth: 1.5,
    borderColor: GOLD,
    alignItems: 'center',
    justifyContent: 'center',
  },

  switchRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 6,
    marginTop: 18,
  },
  switchText: {
    fontFamily: fontFamilies.regular,
    fontSize: 14,
    color: MUTED,
  },
  switchLink: {
    fontFamily: fontFamilies.bold,
    fontSize: 14,
    color: NAVY,
  },

  divider: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 26,
    marginBottom: 16,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: LINE,
  },
  dividerText: {
    fontFamily: fontFamilies.medium,
    fontSize: 12,
    color: '#94A3B8',
  },
  altRow: {
    flexDirection: 'row',
    gap: 10,
  },
  altBtn: {
    flex: 1,
    height: 50,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: LINE,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  altText: {
    fontFamily: fontFamilies.semiBold,
    fontSize: 14,
    color: NAVY,
  },

  help: {
    alignItems: 'center',
    marginTop: 24,
    paddingVertical: 8,
  },
  helpText: {
    fontFamily: fontFamilies.regular,
    fontSize: 13,
    color: MUTED,
  },
  helpLink: {
    fontFamily: fontFamilies.semiBold,
    color: NAVY,
  },

  /* dev server modal */
  devOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.5)',
    justifyContent: 'center',
    padding: 24,
  },
  devCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 20,
  },
  devTitle: {
    fontFamily: fontFamilies.bold,
    fontSize: 16,
    color: INK,
    marginBottom: 12,
  },
  devInput: {
    height: 48,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: LINE,
    paddingHorizontal: 12,
    fontFamily: fontFamilies.medium,
    color: INK,
  },
  devRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 16,
  },
  devGhost: {
    paddingHorizontal: 16,
    height: 44,
    justifyContent: 'center',
  },
  devGhostText: {
    fontFamily: fontFamilies.semiBold,
    color: MUTED,
  },
  devSave: {
    paddingHorizontal: 20,
    height: 44,
    borderRadius: 12,
    backgroundColor: NAVY,
    justifyContent: 'center',
  },
  devSaveText: {
    fontFamily: fontFamilies.bold,
    color: '#FFFFFF',
  },
});
