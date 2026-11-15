// Expo app: today's panchang in the language you pick, and a branded kundli PDF made on the phone.
// It talks only to YOUR backend (../backend), never to LifeAstroAPI with a key.
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, SafeAreaView, ScrollView, StyleSheet, Text, View } from 'react-native';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { A4_PRINT_OPTIONS, renderKundliLiteHtml } from 'lifeastroapi/pdf-html';

// iOS simulator and Expo web: localhost. Android emulator: http://10.0.2.2:3000. A phone: your
// computer's LAN address. Set EXPO_PUBLIC_BACKEND_URL to override.
const BACKEND = process.env.EXPO_PUBLIC_BACKEND_URL ?? 'http://localhost:3000';
const LANGS = [
  ['en', 'English'], ['hi', 'हिन्दी'], ['gu', 'ગુજરાતી'], ['bn', 'বাংলা'], ['ta', 'தமிழ்'], ['te', 'తెలుగు'],
] as const;

type Panchang = {
  tithi: { name: string; paksha: string };
  nakshatra: { name: string };
  yoga: { name: string };
  vara: { weekday: string };
};

async function get<T>(path: string): Promise<T> {
  const res = await fetch(`${BACKEND}${path}`);
  const body = await res.json();
  if (!res.ok) throw new Error(body?.error ?? `HTTP ${res.status}`);
  return body as T;
}

export default function App() {
  const [lang, setLang] = useState<string>('hi');
  const [day, setDay] = useState<Panchang | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setDay(null);
    setError(null);
    get<Panchang>(`/api/panchang?lang=${lang}`).then(setDay, (e) => setError(String(e.message ?? e)));
  }, [lang]);

  const makePdf = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const report = await get<Record<string, unknown>>(`/api/kundli-lite?lang=${lang}`);
      const html = renderKundliLiteHtml(report as never, { companyName: 'Acme Astro', primaryColor: '#6b21a8' });
      const { uri } = await Print.printToFileAsync({ html, ...A4_PRINT_OPTIONS });
      if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(uri, { mimeType: 'application/pdf' });
    } catch (e) {
      setError(String((e as Error).message ?? e));
    } finally {
      setBusy(false);
    }
  }, [lang]);

  return (
    <SafeAreaView style={s.screen}>
      <ScrollView contentContainerStyle={s.body}>
        <Text style={s.title}>Today in Mumbai</Text>
        <View style={s.row}>
          {LANGS.map(([code, label]) => (
            <Pressable key={code} onPress={() => setLang(code)} style={[s.chip, lang === code && s.chipOn]}>
              <Text style={[s.chipText, lang === code && s.chipTextOn]}>{label}</Text>
            </Pressable>
          ))}
        </View>
        {error && <Text style={s.error}>{error}</Text>}
        {!day && !error && <ActivityIndicator />}
        {day && (
          <View style={s.card}>
            <Row k="Tithi" v={`${day.tithi.name} (${day.tithi.paksha})`} />
            <Row k="Nakshatra" v={day.nakshatra.name} />
            <Row k="Yoga" v={day.yoga.name} />
            <Row k="Weekday" v={day.vara.weekday} />
          </View>
        )}
        <Pressable onPress={makePdf} disabled={busy} style={[s.button, busy && { opacity: 0.6 }]}>
          <Text style={s.buttonText}>{busy ? 'Making PDF…' : 'Kundli PDF (sample person)'}</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <View style={s.kv}>
      <Text style={s.k}>{k}</Text>
      <Text style={s.v}>{v}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#fff' },
  body: { padding: 20, gap: 16 },
  title: { fontSize: 24, fontWeight: '600' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderWidth: 1, borderColor: '#ddd', borderRadius: 16, paddingHorizontal: 12, paddingVertical: 6 },
  chipOn: { backgroundColor: '#6b21a8', borderColor: '#6b21a8' },
  chipText: { color: '#333' },
  chipTextOn: { color: '#fff' },
  card: { borderWidth: 1, borderColor: '#eee', borderRadius: 12, padding: 16, gap: 10 },
  kv: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  k: { color: '#666' },
  v: { fontWeight: '600', flexShrink: 1, textAlign: 'right' },
  button: { backgroundColor: '#6b21a8', borderRadius: 10, padding: 14, alignItems: 'center' },
  buttonText: { color: '#fff', fontWeight: '600' },
  error: { color: '#b91c1c' },
});
