import React, { useState } from 'react';
import { Alert, StyleSheet, View, Text, TextInput, TouchableOpacity, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { supabase } from '../utils/supabase'; // Adjust path if needed
import { useRouter } from 'expo-router';

export default function AuthScreen() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  async function signInWithEmail() {
    setLoading(true);
    const { error } = await supabase.auth.signInWithPassword({
      email: email,
      password: password,
    });

    if (error) {
      Alert.alert('Login Failed', error.message);
    } else {
      router.replace('/(tabs)/analyzer'); // Route them to the dashboard/analyzer
    }
    setLoading(false);
  }

  async function signUpWithEmail() {
    setLoading(true);
    const { data, error } = await supabase.auth.signUp({
      email: email,
      password: password,
    });

    if (error) {
      Alert.alert('Sign Up Failed', error.message);
    } else if (data.session) {
       router.replace('/(tabs)/analyzer');
    } else {
       Alert.alert('Success', 'Check your email for the confirmation link!');
    }
    setLoading(false);
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.headerContainer}>
        <Text style={styles.logoText}>SwingPro<Text style={styles.logoAccent}>AI</Text></Text>
        <Text style={styles.subtext}>Log in to access your Swing Lab</Text>
      </View>

      <View style={styles.formContainer}>
        <Text style={styles.label}>Email</Text>
        <TextInput
          style={styles.input}
          onChangeText={(text) => setEmail(text)}
          value={email}
          placeholder="email@address.com"
          placeholderTextColor="#64748b"
          autoCapitalize="none"
        />

        <Text style={styles.label}>Password</Text>
        <TextInput
          style={styles.input}
          onChangeText={(text) => setPassword(text)}
          value={password}
          secureTextEntry={true}
          placeholder="Password"
          placeholderTextColor="#64748b"
          autoCapitalize="none"
        />

        <View style={styles.buttonContainer}>
          <TouchableOpacity
            style={[styles.primaryButton, loading && styles.buttonDisabled]}
            onPress={signInWithEmail}
            disabled={loading}
          >
            {loading ? <ActivityIndicator color="#020617" /> : <Text style={styles.primaryButtonText}>Sign In</Text>}
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.secondaryButton, loading && styles.buttonDisabled]}
            onPress={signUpWithEmail}
            disabled={loading}
          >
            <Text style={styles.secondaryButtonText}>Create Account</Text>
          </TouchableOpacity>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#020617', padding: 24, justifyContent: 'center' },
  headerContainer: { marginBottom: 40, alignItems: 'center' },
  logoText: { fontSize: 36, fontWeight: '900', color: '#f1f5f9', letterSpacing: -1 },
  logoAccent: { color: '#00FF66' },
  subtext: { color: '#94a3b8', fontSize: 14, marginTop: 8 },
  formContainer: { width: '100%' },
  label: { color: '#94a3b8', fontSize: 12, fontWeight: '700', textTransform: 'uppercase', marginBottom: 8, marginLeft: 4 },
  input: { backgroundColor: '#0f172a', borderColor: '#1e293b', borderWidth: 1, borderRadius: 12, color: '#f1f5f9', padding: 16, fontSize: 16, marginBottom: 20 },
  buttonContainer: { marginTop: 12, gap: 16 },
  primaryButton: { backgroundColor: '#00FF66', padding: 16, borderRadius: 12, alignItems: 'center' },
  primaryButtonText: { color: '#020617', fontSize: 16, fontWeight: '800' },
  secondaryButton: { backgroundColor: 'transparent', borderColor: '#1e293b', borderWidth: 1, padding: 16, borderRadius: 12, alignItems: 'center' },
  secondaryButtonText: { color: '#f1f5f9', fontSize: 16, fontWeight: '700' },
  buttonDisabled: { opacity: 0.5 },
});