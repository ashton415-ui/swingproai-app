import { requireNativeView } from 'expo';
import * as React from 'react';

import { GreenReaderViewProps } from './GreenReader.types';

const NativeView: React.ComponentType<GreenReaderViewProps> =
  requireNativeView('GreenReader');

export default function GreenReaderView(props: GreenReaderViewProps) {
  return <NativeView {...props} />;
}
