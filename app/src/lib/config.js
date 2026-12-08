// Where the server lives. Fill these in app.json under expo.extra (see README).
// The anon key is meant to be public: access is enforced by the rules in supabase/schema.sql.
import Constants from 'expo-constants';
import { Platform } from 'react-native';

const extra = Constants.expoConfig?.extra || {};

export const SUPABASE_URL = (extra.supabaseUrl || '').replace(/\/$/, '');
export const SUPABASE_ANON_KEY = extra.supabaseAnonKey || '';
export const APP_GROUP = 'group.com.dhvyas.kemcho';
export const REMINDER_HOUR = 20;

// The web build (and a build without a server configured) runs on made-up data, for previews.
export const DEMO = Platform.OS === 'web' || !SUPABASE_URL || !SUPABASE_ANON_KEY;
