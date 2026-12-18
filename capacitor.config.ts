import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'ir.negahdar.app',
  appName: 'Negahdar',
  webDir: 'dist/negahdar/browser',
  plugins: {
    LocalNotifications: {
      smallIcon: 'ic_stat_negahdar',
      iconColor: '#0F766E',
    },
    StatusBar: {
      overlaysWebView: false,
    },
  },
};

export default config;
