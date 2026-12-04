import React from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { ThemeProvider, useTheme } from './src/context/ThemeContext';
import { CartProvider } from './src/context/CartContext';
import { WishlistProvider } from './src/context/WishlistContext';
import { CatalogProvider } from './src/context/CatalogContext';
import { UserProfileProvider } from './src/context/UserProfileContext';
import HomeScreen from './src/screens/HomeScreen';

function AppShell() {
  const { isDark, colors } = useTheme();
  return (
    <CatalogProvider>
      <UserProfileProvider>
        <CartProvider>
          <WishlistProvider>
            <StatusBar style={isDark ? 'light' : 'dark'} backgroundColor={colors.background} />
            <HomeScreen />
          </WishlistProvider>
        </CartProvider>
      </UserProfileProvider>
    </CatalogProvider>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <AppShell />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
