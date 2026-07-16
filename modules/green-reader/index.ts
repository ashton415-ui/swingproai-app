import { requireNativeModule } from 'expo-modules-core';

// This grabs the Kotlin module we named "GreenReader"
const GreenReader = requireNativeModule('GreenReader');

export default GreenReader;