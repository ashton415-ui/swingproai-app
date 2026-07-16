import { Redirect } from 'expo-router';

export default function RootIndex() {
  // This safely anchors the app and funnels everything to your Dashboard tabs
  return <Redirect href="/(tabs)" />;
}