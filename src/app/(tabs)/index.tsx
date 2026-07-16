import React from 'react';
import { useLocalSearchParams } from 'expo-router';
import SwingAnalysisDashboard from '../../components/SwingAnalysisDashboard';

export default function IndexScreen() {
  const { swingId } = useLocalSearchParams<{ swingId?: string }>();
  return <SwingAnalysisDashboard swingId={swingId} />;
}