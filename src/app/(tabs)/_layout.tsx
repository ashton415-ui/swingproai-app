import { Tabs } from 'expo-router';
import { Platform, StyleSheet } from 'react-native';

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarStyle: {
          backgroundColor: '#121212',
          borderTopColor: '#1E1E1E',
          borderTopWidth: StyleSheet.hairlineWidth,
          // Android gesture nav bar needs explicit bottom clearance;
          // iOS safe area is applied automatically by expo-router.
          paddingBottom: Platform.OS === 'android' ? 8 : 0,
          height: Platform.OS === 'android' ? 68 : 84,
        },
        tabBarActiveTintColor: '#00FF66',
        tabBarInactiveTintColor: '#555555',
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '600',
          letterSpacing: 0.3,
        },
      }}>
      <Tabs.Screen
        name="index"
        options={{ title: 'Dashboard' }}
      />
      <Tabs.Screen
        name="history"
        options={{ title: 'History' }}
      />
      <Tabs.Screen
        name="analyzer"
        options={{ title: 'Swing Lab' }}
      />
      <Tabs.Screen
        name="map"
        options={{ title: 'Course Hub' }}
      />
      <Tabs.Screen
        name="bag"
        options={{ title: 'My Bag' }}
      />
      <Tabs.Screen
        name="scorecard"
        options={{ title: 'Log Round' }}
      />
    </Tabs>
  );
}