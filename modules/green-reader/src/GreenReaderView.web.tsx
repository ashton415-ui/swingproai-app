import * as React from 'react';

import { GreenReaderViewProps } from './GreenReader.types';

export default function GreenReaderView(props: GreenReaderViewProps) {
  return (
    <div>
      <iframe
        style={{ flex: 1 }}
        src={props.url}
        onLoad={() => props.onLoad({ nativeEvent: { url: props.url } })}
      />
    </div>
  );
}
