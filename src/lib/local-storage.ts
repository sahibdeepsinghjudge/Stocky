// Phones: give the app a `localStorage` backed by SQLite (Supabase keeps the session in it,
// and the pantry/catalog caches use it). The web build uses the browser's own (local-storage.web.ts).
import 'expo-sqlite/localStorage/install';
