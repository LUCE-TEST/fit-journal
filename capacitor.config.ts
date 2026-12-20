import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.fitjournal.app',
  appName: '轻步健身',
  webDir: 'dist',
  server: {
    androidScheme: 'http',
  },
  plugins: {
    StatusBar: {
      overlaysWebView: false,
      style: 'LIGHT',
      backgroundColor: '#F8F5F0',
    },
  },
};

export default config;
