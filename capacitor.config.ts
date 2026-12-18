import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'app.wayline.tracker',
  appName: 'WAYLINE',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  android: {
    backgroundColor: '#081021',
    allowMixedContent: false,
  },
};

export default config;
