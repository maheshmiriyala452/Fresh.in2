import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import HomeScreen from '../screens/HomeScreen';

export default function AppNavigator() {
  return (
    <NavigationContainer>
      <HomeScreen />
    </NavigationContainer>
  );
}
