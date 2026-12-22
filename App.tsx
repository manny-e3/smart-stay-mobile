import React, { useState, useEffect } from 'react';
import {
  StyleSheet,
  View,
  ActivityIndicator,
  Text,
  Platform,
  BackHandler,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import {
  useFonts,
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
} from '@expo-google-fonts/plus-jakarta-sans';

import { GuestStayProvider, useGuestStay } from './src/context/GuestStayContext';
import { SmartStayHeader } from './src/components/SmartStayHeader';
import { SmartStayBottomNav, SmartStayTab } from './src/components/SmartStayBottomNav';
import { WelcomeScreen } from './src/screens/WelcomeScreen';
import { HomeScreen } from './src/screens/HomeScreen';
import { ControlsScreen } from './src/screens/ControlsScreen';
import { ServicesScreen } from './src/screens/ServicesScreen';
import { ProfileScreen } from './src/screens/ProfileScreen';

import { ConciergeChatModal } from './src/components/ConciergeChatModal';
import { BiometricOfferModal } from './src/components/BiometricOfferModal';
import { FeedbackIssueModal } from './src/components/FeedbackIssueModal';
import { HotelInfoModal } from './src/components/HotelInfoModal';
import { RequestDetailModal } from './src/components/RequestDetailModal';
import { VoiceAssistantModal } from './src/components/VoiceAssistantModal';
import { BookStayModal } from './src/components/BookStayModal';
import { DiningOrderModal } from './src/components/DiningOrderModal';
import { ToastNotification } from './src/components/ToastNotification';
import { BrandLogo } from './src/components/BrandLogo';
import { colors } from './src/theme/colors';

const MainScreen: React.FC = () => {
  const { isAuthenticated, isRestoringSession, requests } = useGuestStay();
  const [activeTab, setActiveTab] = useState<SmartStayTab>('home');
  const [chatOpen, setChatOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [feedbackMode, setFeedbackMode] = useState<'feedback' | 'issue'>('feedback');
  const [hotelInfoOpen, setHotelInfoOpen] = useState(false);
  const [requestDetailOpen, setRequestDetailOpen] = useState(false);
  const [selectedRequestId, setSelectedRequestId] = useState<string | null>(null);

  // New Google Assistant & Suite Booking Modals
  const [voiceAssistantOpen, setVoiceAssistantOpen] = useState(false);
  const [bookStayOpen, setBookStayOpen] = useState(false);
  const [diningOpen, setDiningOpen] = useState(false);

  // Android hardware Back: return to Home before leaving the app
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (isAuthenticated && activeTab !== 'home') {
        setActiveTab('home');
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [isAuthenticated, activeTab]);

  // Land on Home after every sign-in
  useEffect(() => {
    if (isAuthenticated) setActiveTab('home');
  }, [isAuthenticated]);

  const openFeedback = (mode: 'feedback' | 'issue') => {
    setFeedbackMode(mode);
    setFeedbackOpen(true);
  };

  const handleOpenRequestDetail = (requestId: string) => {
    setSelectedRequestId(requestId);
    setRequestDetailOpen(true);
  };

  const showAuth = !isRestoringSession && !isAuthenticated;

  const activeRequestsCount = requests.filter(
    (r) => r.status === 'pending' || r.status === 'in_progress'
  ).length;

  return (
    <SafeAreaView
      style={[styles.safeArea, showAuth && styles.safeAreaAuth]}
      edges={['top', 'left', 'right']}
    >
      <StatusBar style={showAuth ? 'light' : 'dark'} />

      {/* Floating System / Key Notifications */}
      <ToastNotification />

      {isRestoringSession ? (
        /* Restoring a saved sign-in */
        <View style={styles.loadingContainer}>
          <BrandLogo height={52} style={styles.splashLogo} />
          <Text style={styles.splashTitle}>Welcome back</Text>
          <ActivityIndicator size="small" color="#C9A227" style={{ marginTop: 24 }} />
        </View>
      ) : !isAuthenticated ? (
        /* Screen 1: Welcome / Keyless Access Portal */
        <WelcomeScreen onOpenBookStay={() => setBookStayOpen(true)} />
      ) : (
        /* Authenticated Screens 2-5 */
        <View style={styles.screenContainer}>
          <SmartStayHeader onOpenProfile={() => setActiveTab('profile')} />

          {/* Active Screen */}
          <View style={styles.tabContent}>
            {activeTab === 'home' && (
              <HomeScreen
                onNavigateTab={(tab) => setActiveTab(tab)}
                onOpenChat={() => setChatOpen(true)}
                onOpenBookStay={() => setBookStayOpen(true)}
                onOpenRequestDetail={handleOpenRequestDetail}
                onOpenVoiceAssistant={() => setVoiceAssistantOpen(true)}
              />
            )}
            {activeTab === 'controls' && (
              <ControlsScreen
                onOpenVoiceAssistant={() => setVoiceAssistantOpen(true)}
              />
            )}
            {activeTab === 'services' && (
              <ServicesScreen
                onOpenChat={() => setChatOpen(true)}
                onOpenDiningMenu={() => setDiningOpen(true)}
                onOpenRequestDetail={handleOpenRequestDetail}
                onOpenHotelInfo={() => setHotelInfoOpen(true)}
              />
            )}
            {activeTab === 'profile' && (
              <ProfileScreen
                onOpenPreferences={() => setActiveTab('controls')}
                onOpenHotelInfo={() => setHotelInfoOpen(true)}
                onOpenFeedback={(mode) => openFeedback(mode)}
              />
            )}
          </View>

          {/* Bottom 4-Tab Navigation */}
          <SmartStayBottomNav
            activeTab={activeTab}
            onTabChange={setActiveTab}
            serviceBadgeCount={activeRequestsCount}
          />
        </View>
      )}

      {/* Global Modals */}
      <ConciergeChatModal
        visible={chatOpen}
        onClose={() => setChatOpen(false)}
      />

      <BiometricOfferModal />

      <FeedbackIssueModal
        visible={feedbackOpen}
        onClose={() => setFeedbackOpen(false)}
        initialMode={feedbackMode}
      />

      <HotelInfoModal
        visible={hotelInfoOpen}
        onClose={() => setHotelInfoOpen(false)}
      />

      <RequestDetailModal
        visible={requestDetailOpen}
        requestId={selectedRequestId}
        onClose={() => {
          setRequestDetailOpen(false);
          setSelectedRequestId(null);
        }}
      />

      {/* Item 6: Google Assistant Voice Automation Modal */}
      <VoiceAssistantModal
        visible={voiceAssistantOpen}
        onClose={() => setVoiceAssistantOpen(false)}
      />

      <DiningOrderModal
        visible={diningOpen}
        onClose={() => setDiningOpen(false)}
      />

      {/* Item 7: In-App Luxury Suite Reservation Modal */}
      <BookStayModal
        visible={bookStayOpen}
        onClose={() => setBookStayOpen(false)}
      />
    </SafeAreaView>
  );
};

export default function App() {
  const [fontsLoaded] = useFonts({
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
  });

  if (!fontsLoaded) {
    return (
      <View style={styles.loadingContainer}>
        <BrandLogo height={52} style={styles.splashLogo} />
        <Text style={styles.splashTitle}>Guest Keyless Portal</Text>
        <ActivityIndicator size="small" color="#FED255" style={{ marginTop: 24 }} />
      </View>
    );
  }

  return (
    <SafeAreaProvider>
      <GuestStayProvider>
        <MainScreen />
      </GuestStayProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F5F6F8',
  },
  safeAreaAuth: {
    backgroundColor: '#0B1F3A',
  },
  screenContainer: {
    flex: 1,
    backgroundColor: '#F5F6F8',
  },
  tabContent: {
    flex: 1,
  },
  loadingContainer: {
    flex: 1,
    backgroundColor: '#F5F6F8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  splashLogo: {
    marginBottom: 16,
  },
  splashTitle: {
    color: '#0B1F3A',
    fontSize: 22,
    fontWeight: '700',
  },
});
