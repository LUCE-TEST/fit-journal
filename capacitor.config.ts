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
      style: 'LIGHT',
      backgroundColor: '#FAF7F2',
    },
  },
};

export default config;
