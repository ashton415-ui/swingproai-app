import { registerWebModule, NativeModule } from 'expo';

import { GreenReaderModuleEvents } from './GreenReader.types';

class GreenReaderModule extends NativeModule<GreenReaderModuleEvents> {
  PI = Math.PI;
  async setValueAsync(value: string): Promise<void> {
    this.emit('onChange', { value });
  }
  hello() {
    return 'Hello world! 👋';
  }
}

export default registerWebModule(GreenReaderModule, 'GreenReaderModule');
