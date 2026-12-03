import { CapacitorConfig } from '@capacitor/core';

const config: CapacitorConfig = {
  appId: 'com.animex.app',
  appName: 'AnimeX',
  webDir: 'mobile-www',
  android: {
    allowMixedContent: false,
  },
};

export default config;
