// YojanaSathi Native Android Bridge (Capacitor 7) with graceful Web fallbacks
// Uses window.Capacitor.Plugins directly so Cloudflare Workers web builds stay zero-bloat
// and never require native packages in package-lock.json.

export const PUBLIC_WEB_ORIGIN = 'https://yojanasathi.ssingh7.workers.dev';

export function isNativeAndroid() {
  try {
    return Boolean(window?.Capacitor?.isNativePlatform?.());
  } catch {
    return false;
  }
}

function getPlugin(name) {
  return window?.Capacitor?.Plugins?.[name] || null;
}

export async function hapticTap(style = 'LIGHT') {
  try {
    const Haptics = getPlugin('Haptics');
    if (Haptics?.impact) await Haptics.impact({ style });
  } catch { /* ignore on web */ }
}

export async function syncStatusBar(theme = 'light') {
  try {
    const StatusBar = getPlugin('StatusBar');
    if (!StatusBar) return;
    const isDark = theme === 'dark';
    await StatusBar.setBackgroundColor({ color: isDark ? '#0B1215' : '#047857' });
    await StatusBar.setStyle({ style: isDark ? 'DARK' : 'LIGHT' });
  } catch { /* ignore on web */ }
}

export async function hideSplash() {
  try {
    const SplashScreen = getPlugin('SplashScreen');
    if (SplashScreen?.hide) await SplashScreen.hide();
  } catch { /* ignore */ }
}

export async function openExternalPortal(url) {
  if (!url || !/^https?:\/\//i.test(url)) return;
  await hapticTap('LIGHT');
  try {
    const Browser = getPlugin('Browser');
    if (isNativeAndroid() && Browser?.open) {
      await Browser.open({
        url,
        toolbarColor: '#047857',
        presentationStyle: 'popover'
      });
      return;
    }
  } catch { /* fallback below */ }
  window.open(url, '_blank', 'noopener,noreferrer');
}

export async function shareSchemeNative({ title, text, path }) {
  const fullUrl = `${PUBLIC_WEB_ORIGIN}${path || '/'}`;
  const shareText = text ? `${title}\n${text}` : title;
  await hapticTap('LIGHT');
  try {
    const Share = getPlugin('Share');
    if (isNativeAndroid() && Share?.share) {
      await Share.share({
        title: title || 'YojanaSathi',
        text: shareText,
        url: fullUrl,
        dialogTitle: 'Share Scheme'
      });
      return true;
    }
    if (navigator?.share) {
      await navigator.share({ title, text: shareText, url: fullUrl });
      return true;
    }
  } catch { /* fallback to WhatsApp */ }
  const msg = `${title}\n${fullUrl}`;
  window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank', 'noopener,noreferrer');
  return true;
}

function hashIdToInt(str) {
  let h = 2166136261;
  for (let i = 0; i < String(str).length; i++) {
    h ^= String(str).charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h % 2000000000) + 100;
}

export async function scheduleSchemeReminder({ id, title, daysFromNow = 3, lang = 'en' }) {
  const notifId = hashIdToInt(id);
  const triggerAt = new Date(Date.now() + daysFromNow * 24 * 60 * 60 * 1000);
  await hapticTap('MEDIUM');
  try {
    const LocalNotifications = getPlugin('LocalNotifications');
    if (isNativeAndroid() && LocalNotifications) {
      const perm = await LocalNotifications.checkPermissions();
      if (perm?.display !== 'granted') {
        const req = await LocalNotifications.requestPermissions();
        if (req?.display !== 'granted') {
          return { ok: false, reason: 'permission_denied', triggerAt: triggerAt.toISOString() };
        }
      }
      if (LocalNotifications.createChannel) {
        await LocalNotifications.createChannel({
          id: 'yojanasathi-reminders',
          name: 'Scheme Deadline Reminders',
          description: 'Reminders for saved government schemes, scholarships, and hackathons',
          importance: 4,
          visibility: 1
        }).catch(() => {});
      }
      await LocalNotifications.schedule({
        notifications: [{
          id: notifId,
          channelId: 'yojanasathi-reminders',
          title: lang === 'hi' ? 'YojanaSathi रिमाइंडर' : 'YojanaSathi Reminder',
          body: lang === 'hi'
            ? `"${title}" के लिए आवेदन की जांच करें और ज़रूरी कागज़ तैयार रखें।`
            : `Don't forget to apply for "${title}" — check your ready documents in YojanaSathi.`,
          schedule: { at: triggerAt },
          extra: { schemeId: id }
        }]
      });
      return { ok: true, native: true, triggerAt: triggerAt.toISOString() };
    }
  } catch { /* fallback to local reminder record */ }
  return { ok: true, native: false, triggerAt: triggerAt.toISOString() };
}

export async function cancelSchemeReminder(id) {
  try {
    const LocalNotifications = getPlugin('LocalNotifications');
    if (isNativeAndroid() && LocalNotifications?.cancel) {
      await LocalNotifications.cancel({ notifications: [{ id: hashIdToInt(id) }] });
    }
  } catch { /* ignore */ }
}

export function subscribeNetwork(onChange) {
  const emit = online => onChange(Boolean(online));
  const onOnline = () => emit(true);
  const onOffline = () => emit(false);
  window.addEventListener('online', onOnline);
  window.addEventListener('offline', onOffline);

  let capHandle = null;
  const Network = getPlugin('Network');
  if (isNativeAndroid() && Network) {
    Network.getStatus?.().then(st => emit(st?.connected !== false)).catch(() => {});
    Network.addListener?.('networkStatusChange', st => emit(st?.connected !== false))
      .then(h => { capHandle = h; }).catch(() => {});
  }

  return () => {
    window.removeEventListener('online', onOnline);
    window.removeEventListener('offline', onOffline);
    capHandle?.remove?.();
  };
}

export function registerAndroidBackButton(handler) {
  const AppPlugin = getPlugin('App');
  if (!isNativeAndroid() || !AppPlugin?.addListener) return () => {};
  let listenerHandle = null;
  AppPlugin.addListener('backButton', () => {
    const handled = handler();
    if (!handled && AppPlugin.exitApp) {
      AppPlugin.exitApp();
    }
  }).then(h => { listenerHandle = h; }).catch(() => {});
  return () => { listenerHandle?.remove?.(); };
}

// Offline-first bundled catalog loader (reads dist/data/offline-catalog.json packed inside APK)
let offlineCatalogPromise = null;
export async function loadOfflineCatalog() {
  if (!offlineCatalogPromise) {
    offlineCatalogPromise = fetch('/data/offline-catalog.json')
      .then(r => (r.ok ? r.json() : []))
      .catch(() => []);
  }
  return offlineCatalogPromise;
}

export function matchOfflineSchemes(catalog, { category, freeText, opportunityType, state, crossTags = [] }) {
  const q = String(freeText || '').trim().toLowerCase();
  const st = String(state || '').trim().toLowerCase();
  return catalog.filter(s => {
    const elig = s.eligibility || {};
    const opp = elig.opportunityType || 'govt_scheme';
    const roles = Array.isArray(elig.eligibleRoles) ? elig.eligibleRoles : [];
    const dTags = Array.isArray(elig.domainTags) ? elig.domainTags : [];
    if (category && category !== 'all' && s.category !== category && !roles.includes(category) && !dTags.includes(category)) {
      return false;
    }
    if (opportunityType && opportunityType !== 'all' && opp !== opportunityType) return false;
    if (st && st !== 'all india' && elig.state && String(elig.state).toLowerCase() !== 'all' && String(elig.state).toLowerCase() !== st) {
      return false;
    }
    if (q) {
      const hay = `${s.title} ${s.description} ${s.category} ${s.subCategory || ''} ${(elig.perks || []).join(' ')}`.toLowerCase();
      const words = q.split(/\s+/).filter(w => w.length > 1);
      if (!words.every(w => hay.includes(w))) return false;
    }
    if (Array.isArray(elig.requiredTags) && elig.requiredTags.length > 0 && crossTags.length > 0) {
      // keep soft if user didn't filter
    }
    return true;
  }).slice(0, 60);
}
