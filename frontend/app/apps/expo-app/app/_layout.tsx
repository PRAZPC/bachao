import { Slot } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';

import { useEffect, useState } from 'react';
import { loadFonts } from './config/fonts';

// root provider
import { RootProvider } from '../components/root-provider';
// Import global styles
import './global.css';

// Prevent the splash screen from auto-hiding before asset loading is complete.
void SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
   const [fontsLoaded, setFontsLoaded] = useState(false);

  useEffect(() => {
    async function prepare() {
      try {
        // Load fonts
        await loadFonts();
      } catch (e) {
        console.warn(e);
      } finally {
        // Tell the application to render
        setFontsLoaded(true);
        await SplashScreen.hideAsync();
      }
    }

    prepare();
  }, []);

  if (!fontsLoaded) {
    return null; // Keep showing splash screen
  }

  return (
    <RootProvider>
      <Slot />
    </RootProvider>
  );
}
