import React from 'react';
import { Image, ImageStyle, StyleProp } from 'react-native';

const LOGO = require('../../assets/smartstay-logo.png');
const ASPECT = 968 / 372;

/** The SmartStay wordmark (black and blue on white). On dark backgrounds, place it on a white card. */
export const BrandLogo: React.FC<{ height?: number; style?: StyleProp<ImageStyle> }> = ({ height = 28, style }) => (
  <Image
    source={LOGO}
    style={[{ height, width: Math.round(height * ASPECT) }, style]}
    resizeMode="contain"
    accessibilityRole="image"
    accessibilityLabel="SmartStay"
  />
);
