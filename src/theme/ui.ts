import { StyleSheet } from 'react-native';
import { fontFamilies } from './typography';

/**
 * Shared design tokens for the guest app's in-stay screens.
 * Calm canvas, white cards with a hairline border, navy as the primary,
 * gold only for the single most important action or "on" state.
 */
export const ui = {
  canvas: '#F5F6F8',
  card: '#FFFFFF',
  line: '#E8EBF0',
  navy: '#0B1F3A',
  navySoft: '#16305A',
  gold: '#FED255',
  goldSoft: '#FEF6D8',
  ink: '#0F172A',
  text: '#334155',
  muted: '#64748B',
  faint: '#94A3B8',
  green: '#16A34A',
  greenSoft: '#DCFCE7',
  red: '#DC2626',
  redSoft: '#FEE2E2',
  radius: 20,
  gutter: 20,
};

export const uiStyles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: ui.canvas,
  },
  scroll: {
    paddingHorizontal: ui.gutter,
    paddingTop: 4,
    paddingBottom: 32,
  },
  card: {
    backgroundColor: ui.card,
    borderRadius: ui.radius,
    borderWidth: 1,
    borderColor: ui.line,
  },
  pageTitle: {
    fontFamily: fontFamilies.bold,
    fontSize: 26,
    color: ui.ink,
    letterSpacing: -0.4,
  },
  pageSub: {
    fontFamily: fontFamilies.regular,
    fontSize: 14,
    color: ui.muted,
    marginTop: 2,
  },
  sectionTitle: {
    fontFamily: fontFamilies.bold,
    fontSize: 16,
    color: ui.ink,
    marginTop: 28,
    marginBottom: 12,
  },
  rowItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    minHeight: 60,
  },
  rowDivider: {
    height: 1,
    backgroundColor: ui.line,
    marginLeft: 64,
  },
  iconBubble: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: '#F1F4F8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowTitle: {
    fontFamily: fontFamilies.semiBold,
    fontSize: 15,
    color: ui.ink,
  },
  rowSub: {
    fontFamily: fontFamilies.regular,
    fontSize: 13,
    color: ui.muted,
    marginTop: 1,
  },
  primaryBtn: {
    height: 52,
    borderRadius: 14,
    backgroundColor: ui.navy,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 8,
  },
  primaryBtnText: {
    fontFamily: fontFamilies.bold,
    fontSize: 15,
    color: '#FFFFFF',
  },
  secondaryBtn: {
    height: 52,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: ui.line,
    backgroundColor: ui.card,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 8,
  },
  secondaryBtnText: {
    fontFamily: fontFamilies.semiBold,
    fontSize: 15,
    color: ui.navy,
  },
});

export const greetingForNow = (date = new Date()) => {
  const h = date.getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
};
