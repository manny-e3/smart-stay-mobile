import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  TextInput,
  ScrollView,
  Animated,
  ActivityIndicator,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import * as Speech from 'expo-speech';
import {
  useAudioRecorder,
  useAudioRecorderState,
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
} from 'expo-audio';
import { useGuestStay } from '../context/GuestStayContext';
import { guestApi, VoiceCommandResponse } from '../services/guestApi';
import { shadows } from '../theme/shadows';

interface VoiceAssistantModalProps {
  visible: boolean;
  onClose: () => void;
}

const CATEGORIZED_PROMPTS = [
  {
    category: 'Suite Controls',
    icon: 'flash-outline' as const,
    color: '#4285F4',
    prompts: [
      { label: 'Turn off all lights', icon: 'bulb-outline' as const },
      { label: 'Set AC to 21 degrees', icon: 'thermometer-outline' as const },
      { label: 'Turn on cinema mode', icon: 'videocam-outline' as const },
      { label: 'Close the curtains', icon: 'browsers-outline' as const },
      { label: 'Mute the TV', icon: 'volume-mute-outline' as const },
    ],
  },
  {
    category: 'Guest Services & Info',
    icon: 'shield-checkmark-outline' as const,
    color: '#10B981',
    prompts: [
      { label: 'Turn on do not disturb', icon: 'moon-outline' as const },
      { label: 'Bring extra towels', icon: 'bed-outline' as const },
      { label: 'What is the Wi-Fi password?', icon: 'wifi-outline' as const },
      { label: 'What time is breakfast?', icon: 'restaurant-outline' as const },
      { label: 'Pool and gym hours', icon: 'fitness-outline' as const },
    ],
  },
];

export const VoiceAssistantModal: React.FC<VoiceAssistantModalProps> = ({ visible, onClose }) => {
  const {
    refreshStayData,
    sendDeviceCommand,
    toggleDnd,
    dndActive,
    setLightingScene,
    adjustTargetTemp,
    toggleTvMute,
    toggleTvPower,
    requestHousekeeping,
  } = useGuestStay();

  const [isListening, setIsListening] = useState(false);
  const [speechText, setSpeechText] = useState('');
  const [loading, setLoading] = useState(false);
  const [autoExecutingIn, setAutoExecutingIn] = useState<number | null>(null);
  const inputRef = useRef<any>(null);
  const autoExecuteTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latestTranscriptRef = useRef('');
  const [lastResponse, setLastResponse] = useState<VoiceCommandResponse | null>(null);
  const [speakingActive, setSpeakingActive] = useState(false);

  const audioRecorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const recorderState = useAudioRecorderState(audioRecorder);

  // Animated pulse rings
  const [pulseAnim1] = useState(() => new Animated.Value(1));
  const [pulseAnim2] = useState(() => new Animated.Value(1));
  const [waveHeights] = useState(() => [
    new Animated.Value(8),
    new Animated.Value(18),
    new Animated.Value(32),
    new Animated.Value(22),
    new Animated.Value(12),
  ]);

  // Pulse animation loop
  useEffect(() => {
    let animLoop: Animated.CompositeAnimation | null = null;
    if (isListening) {
      animLoop = Animated.loop(
        Animated.parallel([
          Animated.sequence([
            Animated.timing(pulseAnim1, { toValue: 1.35, duration: 800, useNativeDriver: true }),
            Animated.timing(pulseAnim1, { toValue: 1, duration: 800, useNativeDriver: true }),
          ]),
          Animated.sequence([
            Animated.timing(pulseAnim2, { toValue: 1.55, duration: 1100, useNativeDriver: true }),
            Animated.timing(pulseAnim2, { toValue: 1, duration: 1100, useNativeDriver: true }),
          ]),
          ...waveHeights.map((h, i) =>
            Animated.sequence([
              Animated.timing(h, { toValue: 10 + Math.random() * 28, duration: 300 + i * 50, useNativeDriver: false }),
              Animated.timing(h, { toValue: 6 + Math.random() * 12, duration: 300 + i * 50, useNativeDriver: false }),
            ])
          ),
        ])
      );
      animLoop.start();
    } else {
      pulseAnim1.setValue(1);
      pulseAnim2.setValue(1);
      waveHeights.forEach((h, i) => h.setValue([8, 16, 24, 16, 8][i] || 12));
    }

    return () => {
      animLoop?.stop();
    };
  }, [isListening, pulseAnim1, pulseAnim2, waveHeights]);

  // Clear auto-executing timers
  const clearAutoTimers = () => {
    if (autoExecuteTimerRef.current) {
      clearTimeout(autoExecuteTimerRef.current);
      autoExecuteTimerRef.current = null;
    }
    setAutoExecutingIn(null);
  };

  const stopSpeaking = () => {
    try {
      Speech.stop();
    } catch {
      // ignore
    }
    if (Platform.OS === 'web' && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
    setSpeakingActive(false);
  };

  // Wipes the previous command, reply and any pending timers so the next one starts fresh
  const resetSession = () => {
    clearAutoTimers();
    stopSpeaking();
    latestTranscriptRef.current = '';
    setSpeechText('');
    setLastResponse(null);
  };

  // Speech text change handler with automatic debounce execution
  const handleSpeechTextChange = (text: string) => {
    setSpeechText(text);
    clearAutoTimers();

    const trimmed = text.trim();
    if (trimmed.length >= 3 && !loading) {
      setAutoExecutingIn(1);
      autoExecuteTimerRef.current = setTimeout(() => {
        clearAutoTimers();
        executeVoiceCommand(trimmed);
      }, 1400);
    }
  };

  // Native & Web Speech synthesis helper
  const speakResponse = (text: string) => {
    if (!text) return;
    try {
      Speech.stop();
      setSpeakingActive(true);
      Speech.speak(text, {
        language: 'en-US',
        pitch: 1.0,
        rate: 0.95,
        onStart: () => setSpeakingActive(true),
        onDone: () => setSpeakingActive(false),
        onStopped: () => setSpeakingActive(false),
        onError: () => setSpeakingActive(false),
      });
    } catch {
      if (Platform.OS === 'web' && typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
          const utterance = new SpeechSynthesisUtterance(text);
          utterance.rate = 1.0;
          utterance.pitch = 1.0;
          utterance.onstart = () => setSpeakingActive(true);
          utterance.onend = () => setSpeakingActive(false);
          utterance.onerror = () => setSpeakingActive(false);
          window.speechSynthesis.speak(utterance);
        } catch {
          setSpeakingActive(false);
        }
      } else {
        setSpeakingActive(false);
      }
    }
  };

  const toggleSpeech = (text: string) => {
    if (speakingActive) {
      try {
        Speech.stop();
      } catch {
        // ignore
      }
      if (Platform.OS === 'web' && typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // ignore
        }
      }
      setSpeakingActive(false);
    } else {
      speakResponse(text);
    }
  };

  // Stop recording and send audio clip to backend for transcription & execution
  const stopAndSendAudio = async () => {
    setIsListening(false);
    clearAutoTimers();
    setLoading(true);

    try {
      await audioRecorder.stop();
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => { });
      const uri = audioRecorder.uri;
      if (!uri) {
        const msg = 'No audio was recorded. Please try again.';
        setLastResponse({ action: 'error', speechReply: msg, originalPrompt: '' });
        speakResponse(msg);
        return;
      }

      const res: any = await guestApi.sendVoiceAudio(uri, Platform.OS === 'web' ? 'audio/webm' : 'audio/mp4');
      const voiceData = res.data || (res.speechReply ? res : null);
      if (res.success && voiceData) {
        const spokenText = voiceData.transcript || voiceData.originalPrompt || '';
        // Show what was heard in the reply card, and leave the input empty for the next command
        setSpeechText('');
        setLastResponse({ ...voiceData, originalPrompt: spokenText });
        speakResponse(voiceData.speechReply);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => { });
        await refreshStayData();
        return;
      }

      const errMsg = res.message || 'Could not understand that voice command. Please try again.';
      setLastResponse({ action: 'error', speechReply: errMsg, originalPrompt: '' });
      speakResponse(errMsg);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => { });
    } catch {
      const errMsg = 'Failed to process voice recording. Check your connection and try again.';
      setLastResponse({ action: 'error', speechReply: errMsg, originalPrompt: '' });
      speakResponse(errMsg);
    } finally {
      setLoading(false);
    }
  };

  // Toggle listening: Web SpeechRecognition on web (with audio fallback), or in-app mic recording on native
  const handleToggleListening = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => { });

    // If currently recording audio on native/web, stop and send to server for transcription
    if (recorderState.isRecording) {
      await stopAndSendAudio();
      return;
    }

    if (loading) return;

    // If user has typed a new command (and not currently listening), execute it immediately
    if (speechText.trim().length > 0 && !isListening) {
      clearAutoTimers();
      executeVoiceCommand(speechText.trim());
      return;
    }

    if (isListening) {
      setIsListening(false);
      clearAutoTimers();
      return;
    }

    // Starting a new command: drop the previous one and its reply
    resetSession();

    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const SpeechRecognition =
        (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

      if (SpeechRecognition) {
        try {
          setIsListening(true);
          setSpeechText('');
          const recognition = new SpeechRecognition();
          recognition.continuous = false;
          recognition.interimResults = true;
          recognition.lang = 'en-US';

          recognition.onresult = (event: any) => {
            const transcript = Array.from(event.results)
              .map((res: any) => res[0].transcript)
              .join('');
            latestTranscriptRef.current = transcript;
            setSpeechText(transcript);
          };

          recognition.onerror = () => {
            setIsListening(false);
          };

          recognition.onend = () => {
            setIsListening(false);
            const finalTranscript = latestTranscriptRef.current.trim();
            if (finalTranscript) {
              latestTranscriptRef.current = '';
              executeVoiceCommand(finalTranscript);
            }
          };

          latestTranscriptRef.current = '';
          recognition.start();
          return;
        } catch {
          setIsListening(false);
        }
      }
    }

    // Native (Expo Go / iOS / Android) & Web fallback: record audio in-app via expo-audio
    try {
      const permission = await requestRecordingPermissionsAsync();
      if (!permission.granted) {
        const msg = 'Microphone permission is required to record voice commands.';
        setLastResponse({ action: 'error', speechReply: msg, originalPrompt: '' });
        speakResponse(msg);
        return;
      }

      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await audioRecorder.prepareToRecordAsync();
      audioRecorder.record();
      setSpeechText('');
      setIsListening(true);

      // Auto-stop after 8 seconds if user doesn't tap stop
      if (autoExecuteTimerRef.current) clearTimeout(autoExecuteTimerRef.current);
      autoExecuteTimerRef.current = setTimeout(() => {
        stopAndSendAudio();
      }, 8000);
    } catch {
      setIsListening(false);
      if (inputRef.current) {
        inputRef.current.focus();
      }
    }
  };

  const handleLocalVoiceIntent = async (text: string): Promise<VoiceCommandResponse> => {
    const lower = text.toLowerCase();

    // 1. LIGHTS
    if (lower.includes('light') || lower.includes('cinema') || lower.includes('relax') || lower.includes('lamp')) {
      if (lower.includes('off') || lower.includes('dark')) {
        await sendDeviceCommand('light', { on: false });
        setLightingScene('all_off');
        return {
          action: 'lights_off',
          speechReply: 'All suite lights turned off. Sleep peacefully.',
          originalPrompt: text,
        };
      }
      if (lower.includes('cinema') || lower.includes('movie')) {
        await sendDeviceCommand('light', { on: true });
        setLightingScene('evening');
        return {
          action: 'cinema_mode',
          speechReply: 'Cinema mode activated. Suite lights adjusted for your screening.',
          originalPrompt: text,
        };
      }
      if (lower.includes('relax')) {
        await sendDeviceCommand('light', { on: true });
        setLightingScene('relax');
        return {
          action: 'relax_lighting',
          speechReply: 'Relaxation lighting enabled.',
          originalPrompt: text,
        };
      }
      await sendDeviceCommand('light', { on: true });
      return {
        action: 'lights_on',
        speechReply: 'Suite lights turned on.',
        originalPrompt: text,
      };
    }

    // 2. CLIMATE / AC
    if (lower.includes('ac') || lower.includes('temp') || lower.includes('cool') || lower.includes('heat') || lower.includes('degree')) {
      if (lower.includes('off') || lower.includes('stop')) {
        await sendDeviceCommand('thermostat', { power: false });
        return {
          action: 'climate_off',
          speechReply: 'Air conditioning turned off.',
          originalPrompt: text,
        };
      }
      const numMatch = lower.match(/\b(\d{2})\b/);
      if (numMatch) {
        const val = parseInt(numMatch[1], 10);
        const setpointC = val > 50 ? Math.round(((val - 32) * 5) / 9) : val;
        await sendDeviceCommand('thermostat', { power: true, setpoint: setpointC, mode: 'cool' });
        return {
          action: 'climate_set',
          speechReply: `Suite climate set to ${val}° with automated fan circulation.`,
          originalPrompt: text,
        };
      }
      if (lower.includes('cooler') || lower.includes('cold')) {
        adjustTargetTemp(-2);
        return {
          action: 'climate_cooler',
          speechReply: 'Lowering temperature by 2 degrees for rapid cooling.',
          originalPrompt: text,
        };
      }
      if (lower.includes('warmer') || lower.includes('warm')) {
        adjustTargetTemp(2);
        return {
          action: 'climate_warmer',
          speechReply: 'Increasing temperature by 2 degrees.',
          originalPrompt: text,
        };
      }
      await sendDeviceCommand('thermostat', { power: true, mode: 'cool' });
      return {
        action: 'climate_adjust',
        speechReply: 'Air conditioning turned on and cooling.',
        originalPrompt: text,
      };
    }

    // 2b. FRIDGE / MINI-BAR
    if (lower.includes('fridge') || lower.includes('refrigerator') || lower.includes('minibar') || lower.includes('mini-bar') || lower.includes('mini bar')) {
      const turnOff = lower.includes('off') || lower.includes('standby');
      await sendDeviceCommand('fridge', { power: !turnOff });
      return {
        action: turnOff ? 'fridge_off' : 'fridge_on',
        speechReply: turnOff ? 'Mini-bar fridge switched to standby.' : 'Mini-bar fridge cooling activated.',
        originalPrompt: text,
      };
    }

    // 3. DO NOT DISTURB / PRIVACY
    if (lower.includes('disturb') || lower.includes('dnd') || lower.includes('privacy')) {
      if (!dndActive) {
        toggleDnd().catch(() => { });
      }
      return {
        action: 'dnd_activated',
        speechReply: 'Do Not Disturb privacy mode is active. Doorbell and staff alerts silenced.',
        originalPrompt: text,
      };
    }

    // 4. TOWELS / HOUSEKEEPING / AMENITIES
    if (
      lower.includes('towel') ||
      lower.includes('clean') ||
      lower.includes('pillow') ||
      lower.includes('water') ||
      lower.includes('toiletr') ||
      lower.includes('ice') ||
      lower.includes('shampoo')
    ) {
      requestHousekeeping(text).catch(() => { });
      return {
        action: 'housekeeping_dispatched',
        speechReply: `I have notified the floor concierge for "${text}". An attendant will deliver it to your suite shortly.`,
        originalPrompt: text,
      };
    }

    // 5. CURTAINS / BLINDS
    if (lower.includes('curtain') || lower.includes('drape') || lower.includes('blind') || lower.includes('shade')) {
      const isClose = lower.includes('close') || lower.includes('shut');
      await sendDeviceCommand('curtain', { action: isClose ? 'close' : 'open' });
      return {
        action: isClose ? 'curtains_closed' : 'curtains_opened',
        speechReply: isClose ? 'Closing motorized suite blackout drapes.' : 'Opening suite motorized sheer curtains.',
        originalPrompt: text,
      };
    }

    // 6. TV / ENTERTAINMENT
    if (lower.includes('tv') || lower.includes('television') || lower.includes('volume')) {
      if (lower.includes('mute')) {
        toggleTvMute();
        return {
          action: 'tv_muted',
          speechReply: 'Smart TV audio muted.',
          originalPrompt: text,
        };
      }
      if (lower.includes('off')) {
        toggleTvPower();
        return {
          action: 'tv_off',
          speechReply: 'Smart TV switched to standby.',
          originalPrompt: text,
        };
      }
      toggleTvPower();
      return {
        action: 'tv_power',
        speechReply: 'Smart TV powered on to main entertainment hub.',
        originalPrompt: text,
      };
    }

    // 7. FAQS (Breakfast, Wi-Fi, Pool, Checkout)
    if (lower.includes('breakfast') || lower.includes('dining time') || lower.includes('food time')) {
      return {
        action: 'faq_breakfast',
        speechReply: 'Breakfast is served daily from 6:30 AM to 10:30 AM at The Grand Brasserie on Floor 1. Room service dining is also available anytime.',
        originalPrompt: text,
      };
    }

    if (lower.includes('wifi') || lower.includes('wi-fi') || lower.includes('internet') || lower.includes('password')) {
      return {
        action: 'faq_wifi',
        speechReply: 'The high-speed hotel Wi-Fi is "SmartStay-Guest". No password is required for checked-in guests, or use access key "LUXURY2026".',
        originalPrompt: text,
      };
    }

    if (lower.includes('checkout') || lower.includes('check-out') || lower.includes('check out') || lower.includes('leave')) {
      return {
        action: 'faq_checkout',
        speechReply: 'Standard check-out is 11:00 AM. You can also request a complimentary 2:00 PM late check-out from the Services screen.',
        originalPrompt: text,
      };
    }

    if (lower.includes('gym') || lower.includes('pool') || lower.includes('spa') || lower.includes('fitness')) {
      return {
        action: 'faq_amenities',
        speechReply: 'The heated pool and wellness spa are open daily from 6:00 AM to 10:00 PM on Level 3. The 24/7 fitness center is accessible anytime with your digital key.',
        originalPrompt: text,
      };
    }

    // 8. General Concierge Fallback
    guestApi.createRequest('other', `[Voice Assistant] ${text}`).catch(() => { });
    return {
      action: 'concierge_assistance',
      speechReply: `I have noted: "${text}". I have informed the front desk concierge to assist with your request.`,
      originalPrompt: text,
    };
  };

  const executeVoiceCommand = async (commandToSend: string) => {
    const text = commandToSend.trim();
    if (!text) return;

    clearAutoTimers();
    stopSpeaking();
    setSpeechText(''); // the command moves to the reply card ("Heard: …"), freeing the box for the next one
    setLoading(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => { });

    try {
      const res: any = await guestApi.sendVoiceCommand(text);
      const voiceData = res.data || (res.speechReply ? res : null);
      if (res.success && voiceData) {
        setLastResponse({ ...voiceData, originalPrompt: voiceData.originalPrompt || text });
        speakResponse(voiceData.speechReply);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => { });
        await refreshStayData();
        return;
      }

      if (res.code && res.code !== 'HTTP_404' && res.code !== 'REQUEST_FAILED' && res.message) {
        const errResp: VoiceCommandResponse = {
          action: 'error',
          speechReply: res.message,
          originalPrompt: text,
        };
        setLastResponse(errResp);
        speakResponse(res.message);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => { });
        return;
      }

      // If backend route does not exist or failed, intelligently execute locally
      const localRes = await handleLocalVoiceIntent(text);
      setLastResponse(localRes);
      speakResponse(localRes.speechReply);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => { });
      await refreshStayData();
    } catch {
      try {
        const localRes = await handleLocalVoiceIntent(text);
        setLastResponse(localRes);
        speakResponse(localRes.speechReply);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => { });
        await refreshStayData();
      } catch {
        const fallbackMsg = 'I could not process that request. Please try again.';
        setLastResponse({
          action: 'error',
          speechReply: fallbackMsg,
          originalPrompt: text,
        });
        speakResponse(fallbackMsg);
      }
    } finally {
      setLoading(false);
      setIsListening(false);
    }
  };

  const handleSelectPrompt = (prompt: string) => {
    if (loading) return;
    executeVoiceCommand(prompt);
  };

  const handleClose = () => {
    setIsListening(false);
    if (recorderState.isRecording) {
      audioRecorder.stop().catch(() => { });
      setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => { });
    }
    resetSession();
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" transparent={true} onRequestClose={handleClose}>
      <View style={styles.modalOverlay}>
        <View style={styles.modalCard}>
          {/* Google Assistant Brand Accent Header */}
          <View style={styles.assistantAccentBar}>
            <View style={[styles.assistantDot, { backgroundColor: '#4285F4' }]} />
            <View style={[styles.assistantDot, { backgroundColor: '#EA4335' }]} />
            <View style={[styles.assistantDot, { backgroundColor: '#FBBC05' }]} />
            <View style={[styles.assistantDot, { backgroundColor: '#34A853' }]} />
          </View>

          {/* Modal Header */}
          <View style={styles.header}>
            <View style={styles.headerTitleRow}>
              <View style={styles.assistantBadge}>
                <Ionicons name="sparkles" size={16} color="#4285F4" />
              </View>
              <View style={{ marginLeft: 10, flex: 1 }}>
                <Text style={styles.title}>Google Assistant</Text>
                <Text style={styles.subtitle}>SmartStay Voice Automation</Text>
              </View>
            </View>
            <TouchableOpacity onPress={handleClose} style={styles.closeBtn} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
              <Ionicons name="close" size={20} color="#64748B" />
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.content} contentContainerStyle={{ paddingBottom: 28 }} showsVerticalScrollIndicator={false}>
            {/* Visual Listening Wave Area */}
            <View style={styles.micVisualizerContainer}>
              <Animated.View
                style={[
                  styles.pulseRing,
                  styles.pulseRingOuter,
                  {
                    transform: [{ scale: pulseAnim2 }],
                    opacity: isListening ? 0.25 : 0,
                  },
                ]}
              />
              <Animated.View
                style={[
                  styles.pulseRing,
                  styles.pulseRingInner,
                  {
                    transform: [{ scale: pulseAnim1 }],
                    opacity: isListening ? 0.4 : 0,
                  },
                ]}
              />

              <TouchableOpacity
                style={[styles.micButton, isListening && styles.micButtonActive]}
                onPress={handleToggleListening}
                activeOpacity={0.85}
              >
                {loading ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Ionicons
                    name={isListening ? 'mic' : 'mic-outline'}
                    size={34}
                    color="#FFFFFF"
                  />
                )}
              </TouchableOpacity>

              {/* Sound wave bars */}
              {isListening && (
                <View style={styles.soundWaveRow}>
                  {waveHeights.map((h, idx) => (
                    <Animated.View
                      key={idx}
                      style={[
                        styles.soundWaveBar,
                        {
                          height: h,
                          backgroundColor: ['#4285F4', '#EA4335', '#FBBC05', '#34A853', '#4285F4'][idx] || '#4285F4',
                        },
                      ]}
                    />
                  ))}
                </View>
              )}

              <Text style={styles.micStatusLabel}>
                {loading
                  ? 'Transcribing & executing command...'
                  : recorderState.isRecording
                    ? 'Listening... Speak now, then tap mic to send'
                    : isListening
                      ? 'Listening... Speak your command'
                      : 'Tap microphone to speak or type below'}
              </Text>
            </View>

            {/* Live or Last Transcript Box */}
            <View style={[styles.transcriptCard, isListening && styles.transcriptCardListening]}>
              <Ionicons name="chatbox-ellipses-outline" size={18} color="#4285F4" style={{ marginRight: 8 }} />
              <TextInput
                ref={inputRef}
                style={styles.transcriptInput}
                placeholder={isListening ? 'Speak or type: "Turn off all lights"...' : 'Type or speak: "Set AC to 21°C"'}
                placeholderTextColor="#94A3B8"
                value={speechText}
                onChangeText={handleSpeechTextChange}
                onSubmitEditing={() => {
                  clearAutoTimers();
                  executeVoiceCommand(speechText);
                }}
                returnKeyType="send"
              />
              {speechText.length > 0 && !loading && (
                <TouchableOpacity
                  onPress={() => {
                    clearAutoTimers();
                    executeVoiceCommand(speechText);
                  }}
                  style={styles.sendIconBtn}
                >
                  <Ionicons name="arrow-up-circle" size={28} color="#4285F4" />
                </TouchableOpacity>
              )}
            </View>

            {/* Auto-executing countdown badge */}
            {autoExecutingIn !== null && speechText.trim().length >= 3 && !loading && (
              <View style={styles.autoExecutingBar}>
                <Ionicons name="sparkles" size={15} color="#2563EB" style={{ marginRight: 6 }} />
                <Text style={styles.autoExecutingText}>
                  Speech detected! Acting on command in 1s...
                </Text>
                <TouchableOpacity
                  style={styles.runNowBtn}
                  onPress={() => {
                    clearAutoTimers();
                    executeVoiceCommand(speechText.trim());
                  }}
                >
                  <Text style={styles.runNowText}>Run Now</Text>
                </TouchableOpacity>
              </View>
            )}

            {/* Voice Dictation Instruction Banner */}
            <View style={styles.voiceDictationTip}>
              <View style={styles.voiceDictationIconBadge}>
                <Ionicons name="mic" size={16} color="#FFFFFF" />
              </View>
              <View style={{ flex: 1, marginLeft: 10 }}>
                <Text style={styles.voiceDictationTipTitle}>How to speak on mobile:</Text>
                <Text style={styles.voiceDictationTipText}>
                  Tap the blue <Text style={{ fontWeight: '700' }}>microphone button</Text> above, speak your command, and tap it again to send (or type/dictate in the box).
                </Text>
              </View>
            </View>

            {/* Assistant Voice Response Card */}
            {lastResponse && (
              <View style={styles.responseCard}>
                <View style={styles.responseHeaderRow}>
                  <View style={styles.responseBadge}>
                    <Ionicons name="checkmark-circle" size={14} color="#10B981" />
                    <Text style={styles.responseBadgeText}>
                      {lastResponse.action.replace(/_/g, ' ').toUpperCase()}
                    </Text>
                  </View>
                  <TouchableOpacity
                    onPress={() => toggleSpeech(lastResponse.speechReply)}
                    style={styles.replaySpeakerBtn}
                    activeOpacity={0.7}
                  >
                    <Ionicons
                      name={speakingActive ? 'volume-high' : 'volume-medium-outline'}
                      size={18}
                      color="#4285F4"
                    />
                    <Text style={styles.replaySpeakerText}>{speakingActive ? 'Speaking' : 'Listen'}</Text>
                  </TouchableOpacity>
                </View>

                <Text style={styles.speechReplyText}>&quot;{lastResponse.speechReply}&quot;</Text>

                {lastResponse.originalPrompt && (
                  <Text style={styles.originalPromptSub}>
                    Heard: <Text style={{ fontStyle: 'italic' }}>&quot;{lastResponse.originalPrompt}&quot;</Text>
                  </Text>
                )}
              </View>
            )}

            {/* Categorized Quick Action Suggestion Chips */}
            <Text style={styles.sectionHeader}>Instant Voice Commands (Tap to Test):</Text>
            {CATEGORIZED_PROMPTS.map((group, gIdx) => (
              <View key={gIdx} style={styles.categorySection}>
                <View style={styles.categoryTitleRow}>
                  <Ionicons name={group.icon} size={14} color={group.color} style={{ marginRight: 6 }} />
                  <Text style={[styles.categoryTitle, { color: group.color }]}>{group.category}</Text>
                </View>
                <View style={styles.promptsGrid}>
                  {group.prompts.map((p, pIdx) => (
                    <TouchableOpacity
                      key={pIdx}
                      style={styles.promptChip}
                      onPress={() => handleSelectPrompt(p.label)}
                      activeOpacity={0.75}
                    >
                      <Ionicons name={p.icon} size={14} color={group.color} style={{ marginRight: 6 }} />
                      <Text style={styles.promptChipText}>{p.label}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            ))}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.6)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    maxHeight: '88%',
    overflow: 'hidden',
    ...shadows.floating,
  },
  assistantAccentBar: {
    flexDirection: 'row',
    height: 4,
    width: '100%',
  },
  assistantDot: {
    flex: 1,
    height: 4,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  assistantBadge: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#EEF2FF',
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
  content: {
    paddingHorizontal: 20,
  },
  micVisualizerContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 24,
    position: 'relative',
  },
  pulseRing: {
    position: 'absolute',
    borderRadius: 999,
    backgroundColor: '#4285F4',
  },
  pulseRingInner: {
    width: 90,
    height: 90,
  },
  pulseRingOuter: {
    width: 120,
    height: 120,
  },
  micButton: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: '#4285F4',
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.card,
  },
  micButtonActive: {
    backgroundColor: '#EA4335',
  },
  soundWaveRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 36,
    marginTop: 14,
    gap: 6,
  },
  soundWaveBar: {
    width: 4,
    borderRadius: 2,
  },
  micStatusLabel: {
    fontSize: 13,
    color: '#64748B',
    marginTop: 12,
    fontWeight: '500',
  },
  transcriptCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 12,
  },
  transcriptCardListening: {
    borderColor: '#4285F4',
    backgroundColor: '#EFF6FF',
  },
  transcriptInput: {
    flex: 1,
    fontSize: 14,
    color: '#0F172A',
    paddingVertical: 2,
  },
  sendIconBtn: {
    marginLeft: 6,
  },
  autoExecutingBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#EFF6FF',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  autoExecutingText: {
    fontSize: 12,
    color: '#1E40AF',
    fontWeight: '600',
    flex: 1,
  },
  runNowBtn: {
    backgroundColor: '#2563EB',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    marginLeft: 8,
  },
  runNowText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  responseCard: {
    backgroundColor: '#F0FDF4',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#DCFCE7',
    marginBottom: 18,
  },
  responseHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  responseBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  responseBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#059669',
    marginLeft: 4,
  },
  replaySpeakerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  replaySpeakerText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#4285F4',
    marginLeft: 4,
  },
  speechReplyText: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '600',
    color: '#065F46',
  },
  originalPromptSub: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 6,
  },
  sectionHeader: {
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    color: '#64748B',
    marginBottom: 12,
  },
  categorySection: {
    marginBottom: 14,
  },
  categoryTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  categoryTitle: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  promptsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  promptChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  promptChipText: {
    fontSize: 12,
    color: '#1E293B',
    fontWeight: '500',
  },
  voiceDictationTip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EFF6FF',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 11,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#DBEAFE',
  },
  voiceDictationIconBadge: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#2563EB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  voiceDictationTipTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: '#1E40AF',
    marginBottom: 2,
  },
  voiceDictationTipText: {
    fontSize: 11,
    color: '#3B82F6',
    lineHeight: 16,
    fontWeight: '500',
  },
});
