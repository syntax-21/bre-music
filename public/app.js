/* ============================================================
   Bre Music — SPA frontend
   Streams via the official YouTube IFrame player, metadata via
   the local proxy to YouTube Music, synced lyrics via LRCLIB.
   ============================================================ */

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const icon = (id, cls = 'ic') => `<svg class="${cls}"><use href="#${id}"/></svg>`;

const api = async (path) => {
  let url = path;
  if (/^\/api\/(home|charts|moods|search)(\?|$)/.test(url) && !/[?&]hl=/.test(url)) {
    const hl = typeof currentLang === 'function' ? currentLang() : 'id';
    url += (url.includes('?') ? '&' : '?') + 'hl=' + encodeURIComponent(hl);
  }
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${path} -> ${r.status}`);
  return r.json();
};

const fmtTime = (s) => {
  s = Math.max(0, Math.floor(s || 0));
  const m = Math.floor(s / 60), sec = s % 60;
  return `${m}:${String(sec).padStart(2, '0')}`;
};

function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  // optional type for the accent bar colour: 'error' (red) else green
  t.classList.toggle('toast-error', /fail|error|unavailable|can’t|cannot|timed out|bad /i.test(String(msg)));
  t.classList.remove('hidden');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.add('hidden'), 2200);
}

function hueFrom(str) {
  let h = 0;
  const s = String(str || 'home');
  for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0;
  return Math.abs(h) % 360;
}
function applyTint(key) {
  document.documentElement.style.setProperty('--tint', hueFrom(key));
  const main = $('#main');
  if (main) main.style.setProperty('--tint', hueFrom(key));
}
function currentTheme() {
  return document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
}
function updateThemeIcon() {
  const href = currentTheme() === 'light' ? '#i-moon' : '#i-sun';
  const use = $('#theme-ic use');
  if (use) use.setAttribute('href', href);
  const hUse = $('#home-theme-ic use');
  if (hUse) hUse.setAttribute('href', href);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', currentTheme() === 'light' ? '#ebebeb' : '#000000');
}
function toggleTheme() {
  const next = currentTheme() === 'light' ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', next);
  store.set('theme', next);
  updateThemeIcon();
}
function openNowPlaying() {
  $('#nowplaying').classList.remove('hidden');
  document.body.classList.add('np-open');
}
function closeNowPlaying() {
  Player.pending = null;
  $('#nowplaying').classList.add('hidden');
  document.body.classList.remove('np-open');
  // remember the user dismissed the desktop side panel, so it won't auto-reopen
  Player._npDismissed = true;
  renderNowPlaying();
  renderPlayButtons();
  updateLikeButtons();
}
/* On desktop (where Now Playing is a side panel, not a fullscreen overlay),
   show it automatically when a song plays — like Spotify. Skip on mobile and
   if the user has manually closed it. */
function isDesktopWide() {
  // matches the CSS breakpoint where Now Playing becomes a side panel
  return window.matchMedia('(min-width: 900px)').matches;
}
function autoOpenNowPlayingDesktop() {
  if (!isDesktopWide() || Player._npDismissed) return;
  $('#nowplaying').classList.remove('hidden');
  document.body.classList.add('np-open');
}
function focusedSong() { return Player.pending || Player.current; }
function isPreviewing() {
  return !!(Player.pending && (!Player.current || Player.pending.videoId !== Player.current.videoId));
}

/* ================= local library (localStorage) ================= */
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem('smw_' + k)) ?? d; } catch { return d; } },
  set(k, v) { localStorage.setItem('smw_' + k, JSON.stringify(v)); },
};

/* ================= multi-language (i18n) ================= */
const LANGUAGES = [
  { code: 'id', name: 'Bahasa Indonesia', en: 'Indonesian' },
  { code: 'en', name: 'English', en: 'English' },
  { code: 'ms', name: 'Bahasa Melayu', en: 'Malay' },
  { code: 'jw', name: 'Basa Jawa', en: 'Javanese' },
  { code: 'su', name: 'Basa Sunda', en: 'Sundanese' },
  { code: 'ja', name: '日本語', en: 'Japanese' },
  { code: 'ko', name: '한국어', en: 'Korean' },
  { code: 'zh-CN', name: '中文 (简体)', en: 'Chinese (Simplified)' },
  { code: 'zh-TW', name: '中文 (繁體)', en: 'Chinese (Traditional)' },
  { code: 'es', name: 'Español', en: 'Spanish' },
  { code: 'fr', name: 'Français', en: 'French' },
  { code: 'de', name: 'Deutsch', en: 'German' },
  { code: 'pt', name: 'Português', en: 'Portuguese' },
  { code: 'it', name: 'Italiano', en: 'Italian' },
  { code: 'nl', name: 'Nederlands', en: 'Dutch' },
  { code: 'ru', name: 'Русский', en: 'Russian' },
  { code: 'ar', name: 'العربية', en: 'Arabic' },
  { code: 'hi', name: 'हिन्दी', en: 'Hindi' },
  { code: 'th', name: 'ไทย', en: 'Thai' },
  { code: 'vi', name: 'Tiếng Việt', en: 'Vietnamese' },
  { code: 'tl', name: 'Tagalog / Filipino', en: 'Filipino' },
  { code: 'tr', name: 'Türkçe', en: 'Turkish' },
  { code: 'pl', name: 'Polski', en: 'Polish' },
  { code: 'sv', name: 'Svenska', en: 'Swedish' },
  { code: 'uk', name: 'Українська', en: 'Ukrainian' },
  { code: 'bn', name: 'বাংলা', en: 'Bengali' },
  { code: 'ur', name: 'اردو', en: 'Urdu' },
  { code: 'fa', name: 'فارسی', en: 'Persian' },
  { code: 'he', name: 'עברית', en: 'Hebrew' },
  { code: 'el', name: 'Ελληνικά', en: 'Greek' },
  { code: 'cs', name: 'Čeština', en: 'Czech' },
  { code: 'ro', name: 'Română', en: 'Romanian' },
  { code: 'hu', name: 'Magyar', en: 'Hungarian' },
  { code: 'da', name: 'Dansk', en: 'Danish' },
  { code: 'fi', name: 'Suomi', en: 'Finnish' },
  { code: 'no', name: 'Norsk', en: 'Norwegian' },
  { code: 'sk', name: 'Slovenčina', en: 'Slovak' },
  { code: 'bg', name: 'Български', en: 'Bulgarian' },
  { code: 'hr', name: 'Hrvatski', en: 'Croatian' },
  { code: 'sr', name: 'Српски', en: 'Serbian' },
  { code: 'ca', name: 'Català', en: 'Catalan' },
  { code: 'ta', name: 'தமிழ்', en: 'Tamil' },
  { code: 'te', name: 'తెలుగు', en: 'Telugu' },
  { code: 'mr', name: 'मराठी', en: 'Marathi' },
  { code: 'my', name: 'မြန်မာ', en: 'Burmese' },
  { code: 'km', name: 'ខ្មែរ', en: 'Khmer' },
  { code: 'lo', name: 'ລາວ', en: 'Lao' },
  { code: 'sw', name: 'Kiswahili', en: 'Swahili' },
];
const RTL_LANGS = new Set(['ar', 'he', 'fa', 'ur']);

const I18N_BASE = {
  nav_home: 'Home',
  nav_search: 'Search',
  nav_charts: 'Charts',
  nav_library: 'Your Library',
  queue: 'Queue',
  your_library: 'Your Library',
  footer: 'Bre Music · free web music player',
  search_placeholder: 'What do you want to play?',
  now_playing: 'Now Playing',
  tab_song: 'Song',
  tab_lyrics: 'Lyrics',
  tab_queue: 'Queue',
  tab_related: 'Related',
  play_next: 'Play next',
  add_queue: 'Add to queue',
  favorite: 'Favorite',
  playlist: 'Playlist',
  more: 'More',
  download: 'Download',
  share: 'Share',
  widget: 'Widget',
  close: 'Close',
  translate: 'Translate',
  original_off: 'Original (Off)',
  translating: 'Translating…',
  translate_failed: 'Translation failed',
  lyrics_translating_note: 'Translated to',
  no_lyrics_yet: 'No lyrics yet',
  looking_lyrics: 'Looking for lyrics…',
  no_lyrics_found: 'No lyrics found for this track',
  try_again: 'Try again',
  lyrics_by: 'Lyrics provided by',
  good_morning: 'Good morning',
  good_afternoon: 'Good afternoon',
  good_evening: 'Good evening',
  recently_played: 'Recently played',
  browse_all: 'Browse all',
  searching: 'Searching…',
  loading: 'Loading…',
  choose_language: 'Choose Language',
  choose_lyrics_lang: 'Translate Lyrics',
  search_language: 'Search language…',
  language_changed: 'Language changed',
  reconnecting: 'Connection stalled, recovering playback…',
  track_stalled_skip: 'Track stalled, skipping to next…',
  connection_restored: 'Connection restored, resuming playback…',
};

const I18N_PRESETS = {
  en: I18N_BASE,
  id: {
    nav_home: 'Beranda',
    nav_search: 'Cari',
    nav_charts: 'Tangga Lagu',
    nav_library: 'Koleksi',
    queue: 'Antrian',
    your_library: 'Koleksi Kamu',
    footer: 'Bre Music · pemutar musik web gratis',
    search_placeholder: 'Mau putar lagu apa?',
    now_playing: 'Sedang Diputar',
    tab_song: 'Lagu',
    tab_lyrics: 'Lirik',
    tab_queue: 'Antrian',
    tab_related: 'Terkait',
    play_next: 'Putar berikutnya',
    add_queue: 'Tambah ke antrian',
    favorite: 'Favorit',
    playlist: 'Playlist',
    more: 'Lainnya',
    download: 'Unduh',
    share: 'Bagikan',
    widget: 'Widget',
    close: 'Tutup',
    translate: 'Terjemahkan',
    original_off: 'Asli (Matikan Terjemahan)',
    translating: 'Menerjemahkan…',
    translate_failed: 'Gagal menerjemahkan lirik',
    lyrics_translating_note: 'Diterjemahkan ke',
    no_lyrics_yet: 'Belum ada lirik',
    looking_lyrics: 'Mencari lirik…',
    no_lyrics_found: 'Lirik tidak ditemukan untuk lagu ini',
    try_again: 'Coba lagi',
    lyrics_by: 'Lirik oleh',
    good_morning: 'Selamat pagi',
    good_afternoon: 'Selamat siang',
    good_evening: 'Selamat malam',
    recently_played: 'Baru diputar',
    browse_all: 'Jelajahi semua',
    searching: 'Mencari…',
    loading: 'Memuat…',
    choose_language: 'Pilih Bahasa',
    choose_lyrics_lang: 'Terjemahan Lirik',
    search_language: 'Cari bahasa…',
    language_changed: 'Bahasa diubah',
    reconnecting: 'Lagu tersendat, memulihkan pemutaran…',
    track_stalled_skip: 'Lagu macet, lanjut lagu berikutnya…',
    connection_restored: 'Koneksi kembali, melanjutkan lagu…',
  },
  ms: {
    nav_home: 'Utama',
    nav_search: 'Cari',
    nav_charts: 'Carta',
    nav_library: 'Pustaka',
    queue: 'Baris Gilir',
    your_library: 'Pustaka Anda',
    footer: 'Bre Music · pemain muzik web percuma',
    search_placeholder: 'Apa yang anda mahu mainkan?',
    now_playing: 'Sedang Dimainkan',
    tab_song: 'Lagu',
    tab_lyrics: 'Lirik',
    tab_queue: 'Giliran',
    tab_related: 'Berkaitan',
    play_next: 'Main seterusnya',
    add_queue: 'Tambah ke giliran',
    favorite: 'Kegemaran',
    playlist: 'Senarai main',
    more: 'Lagi',
    download: 'Muat turun',
    share: 'Kongsi',
    widget: 'Widget',
    close: 'Tutup',
    translate: 'Terjemah',
    original_off: 'Asal (Matikan)',
    translating: 'Menterjemah…',
    translate_failed: 'Gagal menterjemah',
    lyrics_translating_note: 'Diterjemah ke',
    no_lyrics_yet: 'Tiada lirik lagi',
    looking_lyrics: 'Mencari lirik…',
    no_lyrics_found: 'Lirik tidak ditemui untuk lagu ini',
    try_again: 'Cuba lagi',
    lyrics_by: 'Lirik oleh',
    good_morning: 'Selamat pagi',
    good_afternoon: 'Selamat petang',
    good_evening: 'Selamat malam',
    recently_played: 'Baru dimainkan',
    browse_all: 'Layari semua',
    searching: 'Mencari…',
    loading: 'Memuatkan…',
    choose_language: 'Pilih Bahasa',
    choose_lyrics_lang: 'Terjemahan Lirik',
    search_language: 'Cari bahasa…',
    language_changed: 'Bahasa ditukar',
    reconnecting: 'Main balik tersekat, memulihkan…',
    track_stalled_skip: 'Lagu tersekat, melangkau…',
    connection_restored: 'Sambungan pulih, menyambung lagu…',
  },
  ja: {
    nav_home: 'ホーム',
    nav_search: '検索',
    nav_charts: 'チャート',
    nav_library: 'ライブラリ',
    queue: 'キュー',
    your_library: 'マイライブラリ',
    footer: 'Bre Music · 無料ウェブ音楽プレーヤー',
    search_placeholder: '何を聴きたいですか？',
    now_playing: '再生中',
    tab_song: '曲',
    tab_lyrics: '歌詞',
    tab_queue: 'キュー',
    tab_related: '関連',
    play_next: '次に再生',
    add_queue: 'キューに追加',
    favorite: 'お気に入り',
    playlist: 'プレイリスト',
    more: 'その他',
    download: 'ダウンロード',
    share: '共有',
    widget: 'ウィジェット',
    close: '閉じる',
    translate: '翻訳',
    original_off: '原文 (オフ)',
    translating: '翻訳中…',
    translate_failed: '翻訳に失敗しました',
    lyrics_translating_note: '翻訳言語:',
    no_lyrics_yet: '歌詞がありません',
    looking_lyrics: '歌詞を検索中…',
    no_lyrics_found: 'この曲の歌詞が見つかりません',
    try_again: '再試行',
    lyrics_by: '歌詞提供:',
    good_morning: 'おはようございます',
    good_afternoon: 'こんにちは',
    good_evening: 'こんばんは',
    recently_played: '最近再生した曲',
    browse_all: 'すべて見る',
    searching: '検索中…',
    loading: '読み込み中…',
    choose_language: '言語を選択',
    choose_lyrics_lang: '歌詞を翻訳',
    search_language: '言語を検索…',
    language_changed: '言語を変更しました',
    reconnecting: '再生が停止しました。復旧中…',
    track_stalled_skip: '再生できないため次の曲へ…',
    connection_restored: '接続が回復しました。再開中…',
  },
  ko: {
    nav_home: '홈',
    nav_search: '검색',
    nav_charts: '차트',
    nav_library: '보관함',
    queue: '재생목록',
    your_library: '내 보관함',
    footer: 'Bre Music · 무료 웹 음악 플레이어',
    search_placeholder: '어떤 노래를 듣고 싶나요?',
    now_playing: '지금 재생 중',
    tab_song: '노래',
    tab_lyrics: '가사',
    tab_queue: '대기열',
    tab_related: '관련 항목',
    play_next: '다음에 재생',
    add_queue: '대기열에 추가',
    favorite: '좋아요',
    playlist: '플레이리스트',
    more: '더보기',
    download: '다운로드',
    share: '공유',
    widget: '위젯',
    close: '닫기',
    translate: '번역',
    original_off: '원문 (끄기)',
    translating: '번역 중…',
    translate_failed: '번역 실패',
    lyrics_translating_note: '번역:',
    no_lyrics_yet: '가사가 없습니다',
    looking_lyrics: '가사 찾는 중…',
    no_lyrics_found: '이 곡의 가사를 찾을 수 없습니다',
    try_again: '다시 시도',
    lyrics_by: '가사 제공:',
    good_morning: '좋은 아침이에요',
    good_afternoon: '좋은 오후예요',
    good_evening: '좋은 저녁이에요',
    recently_played: '최근 재생한 곡',
    browse_all: '모두 둘러보기',
    searching: '검색 중…',
    loading: '불러오는 중…',
    choose_language: '언어 선택',
    choose_lyrics_lang: '가사 번역',
    search_language: '언어 검색…',
    language_changed: '언어가 변경되었습니다',
    reconnecting: '재생이 멈췄습니다. 복구 중…',
    track_stalled_skip: '재생 오류로 다음 곡으로 이동…',
    connection_restored: '연결 복구됨, 재생 재개 중…',
  },
  'zh-CN': {
    nav_home: '主页',
    nav_search: '搜索',
    nav_charts: '排行榜',
    nav_library: '音乐库',
    queue: '播放队列',
    your_library: '我的音乐库',
    footer: 'Bre Music · 免费网页音乐播放器',
    search_placeholder: '想听什么歌？',
    now_playing: '正在播放',
    tab_song: '歌曲',
    tab_lyrics: '歌词',
    tab_queue: '队列',
    tab_related: '相关',
    play_next: '下一首播放',
    add_queue: '加入队列',
    favorite: '收藏',
    playlist: '歌单',
    more: '更多',
    download: '下载',
    share: '分享',
    widget: '小组件',
    close: '关闭',
    translate: '翻译',
    original_off: '原文 (关闭)',
    translating: '正在翻译…',
    translate_failed: '翻译失败',
    lyrics_translating_note: '已翻译为',
    no_lyrics_yet: '暂无歌词',
    looking_lyrics: '正在查找歌词…',
    no_lyrics_found: '未找到这首歌的歌词',
    try_again: '重试',
    lyrics_by: '歌词来源:',
    good_morning: '早上好',
    good_afternoon: '下午好',
    good_evening: '晚上好',
    recently_played: '最近播放',
    browse_all: '浏览全部',
    searching: '搜索中…',
    loading: '加载中…',
    choose_language: '选择语言',
    choose_lyrics_lang: '翻译歌词',
    search_language: '搜索语言…',
    language_changed: '语言已切换',
    reconnecting: '播放卡顿，正在恢复…',
    track_stalled_skip: '播放卡住，切换下一首…',
    connection_restored: '网络已恢复，继续播放…',
  },
  es: {
    nav_home: 'Inicio',
    nav_search: 'Buscar',
    nav_charts: 'Éxitos',
    nav_library: 'Biblioteca',
    queue: 'Cola',
    your_library: 'Tu biblioteca',
    footer: 'Bre Music · reproductor web gratuito',
    search_placeholder: '¿Qué quieres escuchar?',
    now_playing: 'Reproduciendo',
    tab_song: 'Canción',
    tab_lyrics: 'Letras',
    tab_queue: 'Cola',
    tab_related: 'Relacionado',
    play_next: 'Siguiente',
    add_queue: 'Añadir a la cola',
    favorite: 'Favorito',
    playlist: 'Playlist',
    more: 'Más',
    download: 'Descargar',
    share: 'Compartir',
    widget: 'Widget',
    close: 'Cerrar',
    translate: 'Traducir',
    original_off: 'Original (Desactivado)',
    translating: 'Traduciendo…',
    translate_failed: 'Error al traducir',
    lyrics_translating_note: 'Traducido a',
    no_lyrics_yet: 'Sin letras todavía',
    looking_lyrics: 'Buscando letras…',
    no_lyrics_found: 'No se encontraron letras',
    try_again: 'Reintentar',
    lyrics_by: 'Letras por',
    good_morning: 'Buenos días',
    good_afternoon: 'Buenas tardes',
    good_evening: 'Buenas noches',
    recently_played: 'Escuchado recientemente',
    browse_all: 'Explorar todo',
    searching: 'Buscando…',
    loading: 'Cargando…',
    choose_language: 'Elegir idioma',
    choose_lyrics_lang: 'Traducir letras',
    search_language: 'Buscar idioma…',
    language_changed: 'Idioma cambiado',
    reconnecting: 'Reproducción detenida, recuperando…',
    track_stalled_skip: 'Pista atascada, saltando…',
    connection_restored: 'Conexión restaurada, reanudando…',
  },
  ar: {
    nav_home: 'الرئيسية',
    nav_search: 'بحث',
    nav_charts: 'القوائم',
    nav_library: 'مكتبتك',
    queue: 'قائمة الانتظار',
    your_library: 'مكتبتك',
    footer: 'Bre Music · مشغل موسيقى ويب مجاني',
    search_placeholder: 'ماذا تريد أن تسمع؟',
    now_playing: 'قيد التشغيل',
    tab_song: 'الأغنية',
    tab_lyrics: 'الكلمات',
    tab_queue: 'الانتظار',
    tab_related: 'ذات صلة',
    play_next: 'تشغيل التالي',
    add_queue: 'إضافة للقائمة',
    favorite: 'مفضلة',
    playlist: 'قائمة تشغيل',
    more: 'المزيد',
    download: 'تنزيل',
    share: 'مشاركة',
    widget: 'أداة',
    close: 'إغلاق',
    translate: 'ترجمة',
    original_off: 'الأصلي (إيقاف)',
    translating: 'جارٍ الترجمة…',
    translate_failed: 'فشلت الترجمة',
    lyrics_translating_note: 'مترجم إلى',
    no_lyrics_yet: 'لا توجد كلمات بعد',
    looking_lyrics: 'جارٍ البحث عن الكلمات…',
    no_lyrics_found: 'لم يتم العثور على كلمات لهذه الأغنية',
    try_again: 'حاول مجدداً',
    lyrics_by: 'الكلمات بواسطة',
    good_morning: 'صباح الخير',
    good_afternoon: 'مساء الخير',
    good_evening: 'مساء الخير',
    recently_played: 'تم تشغيلها مؤخراً',
    browse_all: 'تصفح الكل',
    searching: 'جارٍ البحث…',
    loading: 'جارٍ التحميل…',
    choose_language: 'اختر اللغة',
    choose_lyrics_lang: 'ترجمة الكلمات',
    search_language: 'ابحث عن لغة…',
    language_changed: 'تم تغيير اللغة',
    reconnecting: 'توقف التشغيل، جارٍ الاستعادة…',
    track_stalled_skip: 'توقف المسار، جارٍ التخطي…',
    connection_restored: 'تمت استعادة الاتصال…',
  },
};

let _appLang = store.get('lang', '') || (String(navigator.language || 'id').toLowerCase().startsWith('id') ? 'id' : 'en');
let _activeDict = I18N_PRESETS[_appLang] || store.get('i18n_' + _appLang, null) || I18N_BASE;

function currentLang() { return _appLang || 'id'; }
function langInfo(code) { return LANGUAGES.find((l) => l.code === code) || { code, name: code.toUpperCase(), en: code }; }
function t(key) { return (_activeDict && _activeDict[key]) || I18N_BASE[key] || key; }

function applyStaticI18n() {
  const code = currentLang();
  document.documentElement.lang = code;
  document.documentElement.dir = RTL_LANGS.has(code) ? 'rtl' : 'ltr';
  $$('[data-i18n]').forEach((el) => {
    const k = el.getAttribute('data-i18n');
    if (k) el.textContent = t(k);
  });
  const shortCode = code.split('-')[0].toUpperCase();
  const lc = $('#lang-code');
  if (lc) lc.textContent = shortCode;
  const hlc = $('#home-lang-code');
  if (hlc) hlc.textContent = shortCode;
  updateLyricsTransButton();
}

/* ---- Resilient multi-provider translation (Client Direct IP -> Server Fallback) ----
   Calling Google's CORS-enabled endpoints directly from the user's device avoids shared
   Vercel datacenter 429 rate-limits, with automatic cascade to /api/translate if needed. */
const _clientTrCache = new Map();
async function translateLinesReliable(rawLines, target) {
  const lines = (rawLines || []).map((x) => String(x ?? '').replace(/\r/g, '').replace(/\n+/g, ' ').trim());
  const uniqueMap = new Map();
  const unique = [];
  for (const line of lines) {
    if (!line || line === '♪' || line === '…') continue;
    if (!uniqueMap.has(line)) {
      uniqueMap.set(line, unique.length);
      unique.push(line);
    }
  }
  if (!unique.length) return lines.map(() => '');

  const cKey = `${target}:${unique.join('\u0001')}`;
  let trUnique = _clientTrCache.get(cKey);
  if (!trUnique) {
    // Split into clean chunks (max 24 lines / ~1200 chars)
    const chunks = [];
    let cur = [], curLen = 0;
    for (let i = 0; i < unique.length; i++) {
      const s = unique[i];
      if (cur.length >= 24 || (cur.length && curLen + s.length + 10 > 1200)) {
        chunks.push(cur); cur = []; curLen = 0;
      }
      cur.push({ idx: i, text: s });
      curLen += s.length + 10;
    }
    if (cur.length) chunks.push(cur);

    const out = new Array(unique.length).fill('');
    let okAll = true;
    for (const chunk of chunks) {
      const texts = chunk.map((c) => c.text);
      let res = null;
      // Provider 1: clients5 dict-chrome-ex (returns exact 1-to-1 JSON array, ACAO: *)
      try {
        const body = new URLSearchParams();
        for (const s of texts) body.append('q', s);
        const r = await fetch(`https://clients5.google.com/translate_a/t?client=dict-chrome-ex&sl=auto&tl=${encodeURIComponent(target)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
          body: body.toString(),
        });
        if (r.ok) {
          const j = await r.json();
          if (Array.isArray(j)) {
            if (texts.length === 1 && typeof j[0] === 'string') res = [j[0].trim()];
            else if (j.length === texts.length) res = j.map((it) => (Array.isArray(it) ? String(it[0] || '') : String(it || '')).trim());
          }
        }
      } catch {}

      // Provider 2: translate.googleapis.com gtx GET directly from user IP (ACAO: *)
      if (!res) {
        try {
          const u = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${encodeURIComponent(target)}&dt=t&q=${encodeURIComponent(texts.join('\n'))}`;
          const r = await fetch(u);
          if (r.ok) {
            const j = await r.json();
            const full = Array.isArray(j && j[0]) ? j[0].map((seg) => (seg && seg[0]) || '').join('') : '';
            const sp = full.split('\n').map((x) => x.trim());
            if (sp.length) res = texts.map((orig, i) => sp[i] || orig);
          }
        } catch {}
      }

      if (!res) { okAll = false; break; }
      for (let k = 0; k < chunk.length; k++) out[chunk[k].idx] = res[k] || '';
    }

    // Provider 3: Backend /api/translate fallback (multi-provider on server)
    if (!okAll) {
      const r = await fetch('/api/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ target, lines: unique }),
      });
      if (!r.ok) throw new Error('translate failed');
      const d = await r.json();
      if (!Array.isArray(d.translations)) throw new Error('bad translate response');
      trUnique = d.translations;
    } else {
      trUnique = out;
    }

    if (_clientTrCache.size > 120) {
      const first = _clientTrCache.keys().next().value;
      if (first !== undefined) _clientTrCache.delete(first);
    }
    _clientTrCache.set(cKey, trUnique);
  }

  return lines.map((line) => {
    if (!line || line === '♪' || line === '…') return '';
    const i = uniqueMap.get(line);
    return i !== undefined ? (trUnique[i] || '') : '';
  });
}

async function setAppLanguage(code, { silent = false } = {}) {
  const info = langInfo(code);
  _appLang = info.code;
  store.set('lang', _appLang);
  if (I18N_PRESETS[_appLang]) {
    _activeDict = I18N_PRESETS[_appLang];
  } else {
    const cached = store.get('i18n_' + _appLang, null);
    if (cached && typeof cached === 'object') {
      _activeDict = cached;
    } else {
      _activeDict = I18N_BASE;
      applyStaticI18n();
      if (!silent) toast(`${t('translating')} (${info.name})`);
      try {
        const keys = Object.keys(I18N_BASE);
        const vals = keys.map((k) => I18N_BASE[k]);
        const trVals = await translateLinesReliable(vals, _appLang);
        if (Array.isArray(trVals) && trVals.length === keys.length) {
          const built = {};
          keys.forEach((k, i) => { built[k] = trVals[i] || I18N_BASE[k]; });
          _activeDict = built;
          store.set('i18n_' + _appLang, built);
        }
      } catch {}
    }
  }
  applyStaticI18n();
  renderNav();
  updateQueueTab();
  if (typeof renderLyrics === 'function' && Player && Player.current) renderLyrics();
  if (typeof route === 'function') route();
  if (!silent) toast(`${t('language_changed')}: ${info.name}`);
}

function openLanguageModal(mode = 'app') {
  const isLyrics = mode === 'lyrics';
  const selected = isLyrics ? (Player.lyricsLang || '') : currentLang();
  $('#modal-title').textContent = isLyrics ? t('choose_lyrics_lang') : t('choose_language');
  const body = $('#modal-body');
  body.innerHTML = `
    <input type="search" id="lang-search" class="lang-search-inp" placeholder="${esc(t('search_language'))}" autocomplete="off" />
    <div id="lang-list" class="lang-list"></div>
  `;
  const listEl = $('#lang-list', body);
  const searchEl = $('#lang-search', body);

  const renderList = (filter = '') => {
    const q = filter.trim().toLowerCase();
    const items = [];
    if (isLyrics && (!q || 'original off asli matikan'.includes(q))) {
      items.push(`<button type="button" class="lang-row${!selected ? ' active' : ''}" data-lang=""><span>${esc(t('original_off'))}</span><small>OFF</small></button>`);
    }
    for (const l of LANGUAGES) {
      if (q && !l.name.toLowerCase().includes(q) && !l.en.toLowerCase().includes(q) && !l.code.toLowerCase().includes(q)) continue;
      items.push(`<button type="button" class="lang-row${selected === l.code ? ' active' : ''}" data-lang="${esc(l.code)}"><span>${esc(l.name)}</span><small>${esc(l.en)}</small></button>`);
    }
    listEl.innerHTML = items.join('') || `<div class="lyrics-empty" style="padding:20px 0">No match</div>`;
    $$('.lang-row', listEl).forEach((btn) => btn.addEventListener('click', () => {
      const code = btn.dataset.lang || '';
      $('#modal').classList.add('hidden');
      if (isLyrics) setLyricsTranslationLang(code);
      else setAppLanguage(code);
    }));
  };
  renderList('');
  searchEl.addEventListener('input', () => renderList(searchEl.value));
  $('#modal').classList.remove('hidden');
}
const Library = {
  get favorites() { return store.get('fav', []); },
  isFav(id) { return this.favorites.some((s) => s.videoId === id); },
  toggleFav(song) {
    let f = this.favorites;
    if (this.isFav(song.videoId)) { f = f.filter((s) => s.videoId !== song.videoId); toast('Removed from favorites'); }
    else { f.unshift(song); toast('Added to favorites'); }
    store.set('fav', f);
    updateLikeButtons();
    renderSidebarLibrary();
  },
  get playlists() { return store.get('pls', []); },
  createPlaylist(name) {
    const pls = this.playlists;
    const pl = { id: 'local_' + Date.now(), name, tracks: [] };
    pls.unshift(pl); store.set('pls', pls); renderSidebarLibrary(); return pl;
  },
  addToPlaylist(pid, song) {
    const pls = this.playlists;
    const pl = pls.find((p) => p.id === pid);
    if (!pl) return;
    if (!pl.tracks.some((t) => t.videoId === song.videoId)) pl.tracks.push(song);
    store.set('pls', pls);
  },
  removeFromPlaylist(pid, vid) {
    const pls = this.playlists;
    const pl = pls.find((p) => p.id === pid);
    if (!pl) return;
    pl.tracks = pl.tracks.filter((t) => t.videoId !== vid);
    store.set('pls', pls);
  },
  deletePlaylist(pid) { store.set('pls', this.playlists.filter((p) => p.id !== pid)); renderSidebarLibrary(); },
  renamePlaylist(pid, name) {
    const n = String(name || '').trim();
    if (!n) return;
    const pls = this.playlists;
    const pl = pls.find((p) => p.id === pid);
    if (!pl) return;
    pl.name = n;
    store.set('pls', pls);
    renderSidebarLibrary();
  },
  moveInPlaylist(pid, from, dir) {
    const pls = this.playlists;
    const pl = pls.find((p) => p.id === pid);
    if (!pl) return false;
    const to = from + dir;
    if (to < 0 || to >= pl.tracks.length) return false;
    const [item] = pl.tracks.splice(from, 1);
    pl.tracks.splice(to, 0, item);
    store.set('pls', pls);
    return true;
  },
  get saved() { return store.get('sav', []); },
  isSaved(browseId) { return this.saved.some((s) => s.browseId === browseId); },
  toggleSaved(item) {
    let sv = this.saved;
    if (this.isSaved(item.browseId)) { sv = sv.filter((s) => s.browseId !== item.browseId); toast('Removed from library'); }
    else { sv.unshift(item); toast('Saved to library'); }
    store.set('sav', sv);
    renderSidebarLibrary();
  },
  get history() { return store.get('hist', []); },
  pushHistory(song) {
    let h = this.history.filter((s) => s.videoId !== song.videoId);
    h.unshift({ ...song, playedAt: Date.now() });
    store.set('hist', h.slice(0, 100));
    // play stats (local scrobble)
    const st = store.get('stats', {});
    const k = song.videoId;
    if (!st[k]) st[k] = { title: song.title, artist: song.artist || '', thumbnail: song.thumbnail, plays: 0, secs: 0, last: 0 };
    st[k].plays++; st[k].last = Date.now();
    st[k].title = song.title; st[k].thumbnail = song.thumbnail;
    store.set('stats', st);
  },
  get stats() { return store.get('stats', {}); },
  addListenTime(videoId, secs) {
    const st = store.get('stats', {});
    if (st[videoId]) { st[videoId].secs += secs; store.set('stats', st); }
  },
};

/* ================= player state ================= */
const Player = {
  yt: null,
  ready: false,
  queue: [],
  index: -1,
  shuffle: false,
  repeat: 0, // 0 none, 1 all, 2 one
  lyrics: { synced: null, plain: null, source: null, lines: [], translatedLines: null, translatedPlain: null, translatedLang: '' },
  lyricsLang: store.get('lyrics_tl', ''),
  lyricsBrowseId: null,
  relatedBrowseId: null,
  sleepTimer: null,
  speed: 1,
  sbSegments: [],
  sbEnabled: store.get('sb_on', true),
  autoplay: store.get('autoplay', true), // when on, a radio queue is built after the current song
  hq: store.get('yt_hq', false), // false = adaptive YouTube Music audio, true = YouTube max quality
  quality: 'default',
  muted: store.get('muted', false),
  preMuteVol: store.get('vol', 100), // volume to restore after unmute
  cued: false,
  context: '', // human label of where the queue came from (e.g. "Liked Songs")
  wantPlay: false, // true while the user intends playback; false after an explicit pause
  pipResumeTries: 0, // capped retries to resume a background-blocked play
  _lastCur: 0,
  _stuckSince: 0,
  _stallStep: 0,
  _lastPauseRetry: 0,
  _pauseRetries: 0,
  _errRetries: 0,
  pending: null, // song shown in Now Playing while previous track keeps playing
  loadId: 0,
  get current() { return this.queue[this.index] || null; },
};

/* Playback uses the official YouTube IFrame.
   Default: adaptive YouTube Music audio (no forced hd720 lock, prevents mobile stalls).
   Quality ON: YouTube max (1080p–4K) for the highest audio bitrate. */
const QUALITY_RANK = ['highres', 'hd2160', 'hd1440', 'hd1080', 'hd720', 'large', 'medium', 'small', 'tiny'];
const qualityRank = (q) => { const i = QUALITY_RANK.indexOf(q); return i < 0 ? 99 : i; };
function bestQuality() {
  if (!Player.yt || !Player.ready || !Player.yt.getAvailableQualityLevels) return 'highres';
  const levels = Player.yt.getAvailableQualityLevels() || [];
  return QUALITY_RANK.find((q) => levels.includes(q)) || levels[0] || 'highres';
}
function suggestedQuality() { return Player.hq ? 'highres' : 'default'; }
function applyPlaybackQuality() {
  if (!Player.yt || !Player.ready) return;
  if (Player.hq) {
    const best = bestQuality();
    Player.quality = best;
    try { Player.yt.setSize(1920, 1080); } catch {}
    try { Player.yt.setPlaybackQuality(best); } catch {}
  } else {
    // Adaptive bitrate: let YouTube smoothly step down on mobile 4G/flaky networks instead of stalling.
    Player.quality = 'default';
    try { Player.yt.setSize(320, 180); } catch {}
    try { Player.yt.setPlaybackQuality('default'); } catch {}
  }
}
function updateQualityButton() {
  const btn = $('#np-quality');
  if (!btn) return;
  btn.classList.toggle('on', !!Player.hq);
  const span = btn.querySelector('span');
  if (span) span.textContent = Player.hq ? 'Max' : 'Quality';
  btn.title = Player.hq
    ? 'YouTube max quality — tap for YouTube Music audio'
    : 'YouTube Music audio — tap for YouTube max quality';
  document.body.classList.toggle('hq-audio', !!Player.hq);
  syncNpMore();
}
function toggleQuality() {
  Player.hq = !Player.hq;
  store.set('yt_hq', Player.hq);
  updateQualityButton();
  toast(Player.hq ? 'YouTube max quality' : 'YouTube Music audio');
  if (Player.cued || isOfflineSong() || !Player.yt || !Player.ready || !Player.current) {
    applyPlaybackQuality();
    return;
  }
  const t = (Player.yt.getCurrentTime && Player.yt.getCurrentTime()) || 0;
  Player.yt.loadVideoById({
    videoId: Player.current.videoId,
    startSeconds: t,
    suggestedQuality: suggestedQuality(),
  });
  applyPlaybackQuality();
  setTimeout(applyPlaybackQuality, 400);
  setTimeout(applyPlaybackQuality, 1600);
}

window.onYouTubeIframeAPIReady = () => {
  Player.yt = new YT.Player('yt-player', {
    height: '320', width: '180',
    host: 'https://www.youtube.com',
    playerVars: {
      playsinline: 1,
      controls: 0,
      disablekb: 1,
      origin: location.origin,
      modestbranding: 1,
      rel: 0,
      iv_load_policy: 3,
      fs: 0,
    },
    events: {
      onReady: () => {
        Player.ready = true;
        applyVolumeUI(); // apply saved volume, honoring mute state
        applyPlaybackQuality();
        try {
          const iframe = Player.yt.getIframe && Player.yt.getIframe();
          if (iframe) iframe.setAttribute('allow', 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share');
        } catch {}
      },
      onStateChange: (e) => {
        if (e.data === YT.PlayerState.ENDED) {
          try {
            const vid = Player.yt.getVideoData && Player.yt.getVideoData().video_id;
            if (vid && Player.current && vid !== Player.current.videoId) return;
          } catch {}
          Player._stuckSince = 0;
          Player._stallStep = 0;
          nextTrack(true);
        }
        if (e.data === YT.PlayerState.PLAYING) {
          setTimeout(maybeRetryLyrics, 600);
          if (Player.hq) applyPlaybackQuality();
          Player.pipResumeTries = 0;
          Player._pauseRetries = 0;
          Player._errRetries = 0;
          Player._stuckSince = 0;
          Player._stallStep = 0;
        }
        document.body.classList.toggle('paused', e.data !== YT.PlayerState.PLAYING);
        renderPlayButtons();
        syncPipVideo(); // keep the system PiP play/pause icon in step with the music
      },
      onPlaybackQualityChange: (e) => {
        if (!Player.hq) return;
        const best = bestQuality();
        if (e.data && qualityRank(e.data) > qualityRank(best)) applyPlaybackQuality();
      },
      onError: (e) => {
        const code = e && e.data;
        // Transient HTML5 / decoder glitch (2 or 5): retry once from current timestamp before skipping.
        if ((code === 2 || code === 5) && Player.current && Player._errRetries < 1) {
          Player._errRetries++;
          const cur = (Player.yt && Player.yt.getCurrentTime && Player.yt.getCurrentTime()) || 0;
          try {
            Player.yt.loadVideoById({ videoId: Player.current.videoId, startSeconds: Math.max(0, cur), suggestedQuality: suggestedQuality() });
            Player.yt.playVideo();
            return;
          } catch {}
        }
        Player._errRetries = 0;
        toast('Track unavailable, skipping…');
        setTimeout(() => nextTrack(true), 800);
      },
    },
  });
};
(() => { const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; document.head.appendChild(s); })();

function playSong(song, queue = null, index = null, context = '') {
  if (!song || !song.videoId) return;
  song = normalizeSong(song);
  Player.cued = false;
  Player.pending = null;
  Player.context = context || '';
  Player._npDismissed = false; // explicit new playback — allow the desktop panel to show
  if (queue) {
    Player.queue = queue.map((q) => ({ ...normalizeSong(q), _user: false }));
    let idx = index ?? queue.findIndex((q) => q.videoId === song.videoId);
    if (!Number.isFinite(idx) || idx < 0) idx = 0;
    Player.index = idx;
  } else { Player.queue = [{ ...song, _user: false }]; Player.index = 0; }
  startCurrent();
  if (!queue || queue.length <= 1) fetchQueue(song); // build radio queue
}

function userQueueCount() {
  return Player.queue.filter((q, i) => i > Player.index && q._user).length;
}
function alreadyQueued(videoId) {
  return Player.queue.some((q, i) => i > Player.index && q._user && q.videoId === videoId);
}
function queueSong(song, playNext = false) {
  if (!song || !song.videoId) return;
  const s = { ...normalizeSong(song), _user: true };
  if (!Player.current) { playSong(s); return; }
  if (!playNext && alreadyQueued(song.videoId)) {
    toast('Already in your queue');
    renderQueue();
    return;
  }
  if (playNext) {
    Player.queue.splice(Player.index + 1, 0, s);
    toast('Playing next');
  } else {
    let i = Player.index + 1;
    while (i < Player.queue.length && Player.queue[i]._user) i++;
    Player.queue.splice(i, 0, s);
    toast('Added to your queue');
  }
  renderQueue();
}
function removeQueued(i) {
  if (i === Player.index || i < 0 || i >= Player.queue.length) return;
  if (i < Player.index) Player.index--;
  Player.queue.splice(i, 1);
  renderQueue();
}
function clearUserQueue() {
  Player.queue = Player.queue.filter((q, i) => i <= Player.index || !q._user);
  renderQueue();
  toast('Queue cleared');
}
function slimSong(s) {
  if (!s || !s.videoId) return null;
  return {
    videoId: s.videoId,
    _offlineId: s._offlineId || undefined,
    title: s.title || '',
    artist: s.artist || s.subtitle || '',
    thumbnail: s.thumbnail || '',
    duration: s.duration || '',
    playlistId: s.playlistId || '',
    _user: !!s._user,
  };
}
function persistQueue() {
  try {
    if (!Player.queue.length) {
      localStorage.removeItem('smw_qstate');
      return;
    }
    const q = Player.queue.map(slimSong).filter(Boolean).slice(0, 80);
    store.set('qstate', {
      queue: q,
      index: Math.min(Math.max(0, Player.index), q.length - 1),
      shuffle: !!Player.shuffle,
      repeat: Player.repeat || 0,
      speed: Player.speed || 1,
      context: Player.context || '',
    });
  } catch {}
}
function restoreQueue() {
  const st = store.get('qstate', null);
  if (!st || !Array.isArray(st.queue) || !st.queue.length) return false;
  Player.queue = st.queue.map((s) => ({ ...normalizeSong(s), _user: !!s._user }));
  Player.index = Math.min(Math.max(0, Number(st.index) || 0), Player.queue.length - 1);
  Player.shuffle = !!st.shuffle;
  Player.repeat = (st.repeat === 1 || st.repeat === 2) ? st.repeat : 0;
  if (typeof st.speed === 'number' && st.speed > 0) Player.speed = st.speed;
  Player.context = typeof st.context === 'string' ? st.context : '';
  Player.cued = true;
  Player.pending = null;
  const s = Player.current;
  if (!s) return false;
  const loadId = ++Player.loadId;
  if (!isOfflineSong(s)) {
    const tryCue = () => {
      if (loadId !== Player.loadId) return;
      if (!Player.ready) return setTimeout(tryCue, 300);
      try {
        Player.yt.cueVideoById({ videoId: s.videoId, suggestedQuality: suggestedQuality() });
        Player.yt.setPlaybackRate(Player.speed);
      } catch {}
    };
    tryCue();
  }
  renderNowPlaying();
  renderQueue();
  updateLikeButtons();
  renderPlayButtons();
  $('#miniplayer').classList.remove('hidden');
  document.body.classList.add('has-player', 'paused');
  document.title = `${s.title} • Bre Music`;
  applyTint(s.videoId || s.title);
  const shOn = Player.shuffle;
  $('#mini-shuffle') && $('#mini-shuffle').classList.toggle('on', shOn);
  $('#np-shuffle') && $('#np-shuffle').classList.toggle('on', shOn);
  const on = Player.repeat > 0;
  const ic = icon(Player.repeat === 2 ? 'i-repeat-1' : 'i-repeat');
  [$('#mini-repeat'), $('#np-repeat')].forEach((b) => {
    if (!b) return;
    b.classList.toggle('on', on);
    b.innerHTML = ic;
  });
  const sp = $('#np-speed span');
  if (sp) sp.textContent = Player.speed + '×';
  return true;
}
function moveQueued(i, dir) {
  const to = i + dir;
  if (!Number.isFinite(i) || i <= Player.index || to <= Player.index) return;
  if (to >= Player.queue.length) return;
  if (!Player.queue[i] || !Player.queue[i]._user) return;
  if (!Player.queue[to] || !Player.queue[to]._user) return;
  const [item] = Player.queue.splice(i, 1);
  Player.queue.splice(to, 0, item);
  renderQueue();
}

/* ================= Offline Local Audio (IndexedDB) + Dual Engine + Android Media Bridge ================= */
const OfflineDB = {
  _dbp: null,
  open() {
    if (this._dbp) return this._dbp;
    this._dbp = new Promise((resolve, reject) => {
      if (!window.indexedDB) return reject(new Error('IndexedDB unavailable'));
      const req = indexedDB.open('bre_music_offline_v1', 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('tracks')) {
          db.createObjectStore('tracks', { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return this._dbp;
  },
  async list() {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('tracks', 'readonly');
      const req = tx.objectStore('tracks').getAll();
      req.onsuccess = () => resolve((req.result || []).sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0)));
      req.onerror = () => reject(req.error);
    });
  },
  async get(id) {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('tracks', 'readonly');
      const req = tx.objectStore('tracks').get(id);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  },
  async put(rec) {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('tracks', 'readwrite');
      tx.objectStore('tracks').put(rec);
      tx.oncomplete = () => resolve(rec);
      tx.onerror = () => reject(tx.error);
    });
  },
  async remove(id) {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('tracks', 'readwrite');
      tx.objectStore('tracks').delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  },
};

const localAudio = () => $('#local-audio');
let _localObjUrl = null;
function isOfflineSong(s = Player.current) { return !!(s && s._offlineId); }
function stopLocalAudio() {
  const a = localAudio();
  if (!a) return;
  try { a.pause(); a.removeAttribute('src'); a.load(); } catch {}
  if (_localObjUrl) { try { URL.revokeObjectURL(_localObjUrl); } catch {} _localObjUrl = null; }
}
function activeCurrentTime() {
  if (isOfflineSong()) return (localAudio() && localAudio().currentTime) || 0;
  return (Player.yt && Player.ready && Player.yt.getCurrentTime && Player.yt.getCurrentTime()) || 0;
}
function activeDuration() {
  if (isOfflineSong()) {
    const d = localAudio() && localAudio().duration;
    return Number.isFinite(d) ? d : 0;
  }
  return (Player.yt && Player.ready && Player.yt.getDuration && Player.yt.getDuration()) || 0;
}
function activeIsPlaying() {
  if (isOfflineSong()) {
    const a = localAudio();
    return !!(a && !a.paused && !a.ended);
  }
  return !!(Player.yt && Player.ready && Player.yt.getPlayerState && Player.yt.getPlayerState() === YT.PlayerState.PLAYING);
}
function activeSeekTo(sec) {
  const tSec = Math.max(0, Number(sec) || 0);
  if (isOfflineSong()) {
    const a = localAudio();
    if (a) a.currentTime = tSec;
    return;
  }
  if (Player.yt && Player.ready) { try { Player.yt.seekTo(tSec, true); } catch {} }
}

let _lastAndroidMediaKey = '';
function syncAndroidMedia() {
  if (!window.BreAndroid || typeof window.BreAndroid.updateMediaState !== 'function') return;
  const s = Player.current;
  if (!s) return;
  const title = displayTitle(s.title) || s.title || 'Bre Music';
  const artist = s.artist || s.subtitle || '';
  const artUrl = s.thumbnail && String(s.thumbnail).startsWith('http') ? s.thumbnail : '';
  const playing = activeIsPlaying();
  const key = `${title}|${artist}|${artUrl}|${playing}`;
  if (key === _lastAndroidMediaKey) return;
  _lastAndroidMediaKey = key;
  try { window.BreAndroid.updateMediaState(title, artist, artUrl, playing); } catch {}
}

window.__breMediaCmd = (cmd) => {
  if (cmd === 'play') userPlay();
  else if (cmd === 'pause') userPause();
  else if (cmd === 'toggle') togglePlay();
  else if (cmd === 'next') nextTrack(false);
  else if (cmd === 'prev') prevTrack();
};

function startCurrent() {
  Player.cued = false;
  Player.pending = null;
  Player.abLoop = { a: null, b: null };
  Player._cfAdvancing = false;
  syncAbLoopPill();
  const s = Player.current;
  if (!s) return;
  const loadId = ++Player.loadId;

  if (isOfflineSong(s)) {
    if (Player.yt && Player.ready) { try { Player.yt.pauseVideo(); } catch {} }
    stopLocalAudio();
    Player.wantPlay = true;
    (async () => {
      try {
        const rec = await OfflineDB.get(s._offlineId);
        if (loadId !== Player.loadId) return;
        if (!rec || !rec.blob) { toast('File offline tidak ditemukan'); return; }
        const a = localAudio();
        if (!a) return;
        _localObjUrl = URL.createObjectURL(rec.blob);
        a.src = _localObjUrl;
        a.playbackRate = Player.speed || 1;
        const vol = Player.muted ? 0 : Number(store.get('vol', 100));
        a.volume = Math.max(0, Math.min(1, vol / 100));
        ensureOfflineAnalyser();
        await a.play();
        document.body.classList.remove('paused');
        renderPlayButtons();
      } catch {
        toast('Gagal memutar file offline');
      }
    })();
  } else {
    stopLocalAudio();
    const tryPlay = () => {
      if (loadId !== Player.loadId) return;
      if (!Player.ready) return setTimeout(tryPlay, 300);
      Player.wantPlay = true;
      Player.pipResumeTries = 0;
      Player._lastCur = 0;
      Player._stuckSince = Date.now();
      Player._stallStep = 0;
      Player._pauseRetries = 0;
      Player._errRetries = 0;
      Player.yt.loadVideoById({ videoId: s.videoId, suggestedQuality: suggestedQuality() });
      Player.yt.setPlaybackRate(Player.speed);
      Player.yt.playVideo();
      if (Player.hq) applyPlaybackQuality();
    };
    tryPlay();
  }

  if (!isOfflineSong(s)) Library.pushHistory(s);
  Player.lyrics = { synced: null, plain: null, source: null, lines: [], translatedLines: null, translatedPlain: null, translatedLang: '' };
  Player._lyricsRetried = false;
  Player._lyricsDur = 0;
  lastLyricIdx = -1;
  syncFloatLyric('');
  autoOpenNowPlayingDesktop(); // desktop: reveal the side panel when playback starts
  renderNowPlaying();
  renderQueue();
  updateLikeButtons();
  $('#miniplayer').classList.remove('hidden');
  document.body.classList.add('has-player');
  document.title = `${s.title} • Bre Music`;
  applyTint(s.videoId || s.title);
  syncAndroidMedia();
  if ('mediaSession' in navigator) {
    navigator.mediaSession.metadata = new MediaMetadata({
      title: s.title, artist: s.artist || '',
      artwork: s.thumbnail ? [{ src: s.thumbnail, sizes: '544x544' }] : [],
    });
    const setHandler = (action, fn) => {
      try { navigator.mediaSession.setActionHandler(action, fn); } catch {} // ignore unsupported actions
    };
    setHandler('previoustrack', prevTrack);
    setHandler('nexttrack', () => nextTrack(false));
    setHandler('play', userPlay);
    setHandler('pause', userPause);
  }
  loadLyrics(s);
  if (!isOfflineSong(s)) loadSponsorBlock(s.videoId);
  else Player.sbSegments = [];
  Player.relatedBrowseId = null;
  Player.lyricsBrowseId = null;
  $('#related-list').innerHTML = '<div class="loading-note">Loading…</div>';
  Player._relatedLoaded = false;
  if (!isOfflineSong(s) && $('#np-related').classList.contains('active') && !$('#nowplaying').classList.contains('hidden')) {
    setTimeout(() => loadRelated(true), 150);
  }
}

async function fetchQueue(song) {
  const vid = song && song.videoId;
  const loadId = Player.loadId;
  Player._queueFetching = true;
  try {
    const d = await api(`/api/next?videoId=${encodeURIComponent(song.videoId)}${song.playlistId ? `&playlistId=${encodeURIComponent(song.playlistId)}` : ''}`);
    if (Player.cued || loadId !== Player.loadId) return;
    if (!vid || !Player.current || Player.current.videoId !== vid) return;
    Player.lyricsBrowseId = d.lyricsBrowseId;
    Player.relatedBrowseId = d.relatedBrowseId;
    // Autoplay off: skip building the radio queue (lyrics/related still load above).
    if (Player.autoplay && d.queue && d.queue.length > 1) {
      const current = Player.current;
      const userUpcoming = Player.queue.filter((q, i) => i > Player.index && q._user);
      const radio = d.queue
        .filter((q) => q.videoId && q.videoId !== (current && current.videoId))
        .filter((q) => !userUpcoming.some((u) => u.videoId === q.videoId))
        .map((q) => ({ ...normalizeSong(q), artist: q.artist, _user: false }));
      Player.queue = [current, ...userUpcoming, ...radio].filter(Boolean);
      Player.index = 0;
      renderQueue();
    }
    if (!Player.lyrics.synced && !Player.lyrics.plain) loadLyrics(Player.current, { silent: true });
  } catch (e) { console.warn('queue fail', e); }
  finally {
    if (loadId === Player.loadId) Player._queueFetching = false;
  }
}

function nextTrack(auto) {
  if (Player.cued) {
    if (auto) return;
    togglePlay();
    return;
  }
  if (Player.repeat === 2 && auto) { activeSeekTo(0); userPlay(); return; }
  if (!Player.queue.length) return;
  let ni;
  if (Player.shuffle) {
    const userNext = Player.queue.findIndex((q, i) => i > Player.index && q._user);
    if (userNext >= 0) ni = userNext;
    else {
      const others = Player.queue.map((_, i) => i).filter((i) => i !== Player.index);
      if (!others.length) {
        if (Player.repeat === 1) ni = Player.index;
        else return;
      } else ni = others[Math.floor(Math.random() * others.length)];
    }
  } else ni = Player.index + 1;
  if (ni >= Player.queue.length) {
    if (Player.repeat === 1) ni = 0;
    else return;
  }
  Player.index = ni;
  startCurrent();
}
function prevTrack() {
  if (Player.cued) { togglePlay(); return; }
  if (activeCurrentTime() > 4) { activeSeekTo(0); return; }
  if (Player.index > 0) { Player.index--; startCurrent(); }
  else activeSeekTo(0);
}
/* Explicit intent. userPlay/userPause record what the user wants so the PiP
   background-resume loop never fights a deliberate pause. */
function userPlay() {
  Player.wantPlay = true;
  Player.pipResumeTries = 0;
  Player._stuckSince = Date.now();
  Player._stallStep = 0;
  Player._pauseRetries = 0;
  if (isOfflineSong()) {
    const a = localAudio();
    if (a) { a.play().catch(() => {}); }
    document.body.classList.remove('paused');
    renderPlayButtons();
    return;
  }
  if (!Player.yt || !Player.ready) return;
  try { Player.yt.playVideo(); } catch {}
}
function userPause() {
  Player.wantPlay = false;
  if (isOfflineSong()) {
    const a = localAudio();
    if (a) { try { a.pause(); } catch {} }
    document.body.classList.add('paused');
    renderPlayButtons();
    return;
  }
  if (Player.yt && Player.ready) { try { Player.yt.pauseVideo(); } catch {} }
}
function togglePlay() {
  if (!Player.current) return;
  if (Player.cued) {
    const s = Player.current;
    const hasRadio = Player.queue.some((q, i) => i > Player.index && !q._user);
    startCurrent();
    if (!hasRadio && !isOfflineSong(s)) fetchQueue(s);
    return;
  }
  if (activeIsPlaying()) userPause();
  else userPlay();
}
function playPendingSong() {
  const s = Player.pending;
  if (!s || !s.videoId) return togglePlay();
  Player.pending = null;
  Player.context = ''; // picked a standalone song — no collection context
  const userUpcoming = Player.queue.filter((q, i) => i > Player.index && q._user);
  Player.queue = [{ ...normalizeSong(s), _user: false }, ...userUpcoming];
  Player.index = 0;
  startCurrent();
  fetchQueue(s);
}
function toggleNowPlayingPlay() {
  if (isPreviewing()) {
    playPendingSong();
    return;
  }
  togglePlay();
}

/* progress loop + playback stall watchdog */
let _lastTick = null;
setInterval(() => {
  if (!Player.current) return;
  const offline = isOfflineSong();
  if (!offline && (!Player.yt || !Player.ready || !Player.yt.getDuration)) return;
  const cur = activeCurrentTime();
  const state = offline ? (activeIsPlaying() ? 1 : 2) : (Player.yt.getPlayerState ? Player.yt.getPlayerState() : -1);
  const playing = activeIsPlaying();
  const now = Date.now();
  if (playing && _lastTick && !offline) Library.addListenTime(Player.current.videoId, Math.min(2, (now - _lastTick) / 1000));
  _lastTick = now;
  const dur = activeDuration();

  // Watchdog (YouTube stream only): recover from sudden buffering stalls or unexpected mobile pauses.
  if (!offline && Player.wantPlay && !Player.cued) {
    if (Math.abs(cur - (Player._lastCur || 0)) > 0.15) {
      Player._lastCur = cur;
      Player._stuckSince = 0;
      Player._stallStep = 0;
      Player._pauseRetries = 0;
    } else if (state === YT.PlayerState.PAUSED) {
      // Unexpected pause (WebView / network / audio blip) — retry play smoothly up to 5 times.
      if (Player._pauseRetries < 5 && now - (Player._lastPauseRetry || 0) >= 1600) {
        Player._pauseRetries++;
        Player._lastPauseRetry = now;
        try { Player.yt.playVideo(); } catch {}
      }
    } else if (state === YT.PlayerState.BUFFERING || state === YT.PlayerState.UNSTARTED || playing) {
      if (!Player._stuckSince) Player._stuckSince = now;
      const stuckMs = now - Player._stuckSince;
      if (stuckMs >= 7000 && Player._stallStep === 0) {
        Player._stallStep = 1;
        try {
          Player.yt.seekTo(Math.max(0, cur), true);
          Player.yt.playVideo();
        } catch {}
      } else if (stuckMs >= 14500 && Player._stallStep === 1) {
        Player._stallStep = 2;
        toast(t('reconnecting'));
        try {
          Player.yt.loadVideoById({
            videoId: Player.current.videoId,
            startSeconds: Math.max(0, cur),
            suggestedQuality: suggestedQuality(),
          });
          Player.yt.setPlaybackRate(Player.speed);
          Player.yt.playVideo();
        } catch {}
      } else if (stuckMs >= 25000 && Player._stallStep === 2) {
        Player._stallStep = 3;
        if (navigator.onLine) {
          toast(t('track_stalled_skip'));
          nextTrack(true);
        }
      }
    }
  } else {
    Player._stuckSince = 0;
    Player._stallStep = 0;
  }
  // A-B Loop check
  if (playing && Player.abLoop && Player.abLoop.a !== null && Player.abLoop.b !== null && cur >= Player.abLoop.b) {
    activeSeekTo(Player.abLoop.a);
    return;
  }
  // Crossfade smooth volume ramp (respects mute and user saved volume)
  const cfSec = Number(store.get('crossfade', 0)) || 0;
  if (playing && cfSec > 0 && dur > cfSec * 2 + 4 && !Player.muted) {
    const baseVol = Number(store.get('vol', 100)) || 0;
    const fadeInDur = Math.min(3, cfSec);
    const rem = dur - cur;
    let factor = 1;
    if (cur < fadeInDur) factor = Math.max(0.08, cur / fadeInDur);
    else if (rem < cfSec) factor = Math.max(0.05, rem / cfSec);
    if (factor < 1 || Player._cfFaded) {
      Player._cfFaded = factor < 1;
      const effVol = Math.round(baseVol * factor);
      if (offline) {
        const la = localAudio();
        if (la) la.volume = Math.max(0, Math.min(1, effVol / 100));
      } else if (Player.yt && Player.ready) {
        try { Player.yt.setVolume(effVol); } catch {}
      }
    }
    if (rem <= 0.45 && !Player._cfAdvancing && Player.repeat !== 2) {
      Player._cfAdvancing = true;
      nextTrack(true);
      return;
    }
  } else if (Player._cfFaded) {
    Player._cfFaded = false;
    applyVolumeUI();
  }
  // SponsorBlock auto-skip
  if (playing && Player.sbEnabled && Player.sbSegments.length) {
    const seg = Player.sbSegments.find((g) => cur >= g.start && cur < g.end - 0.3);
    if (seg) {
      // if the segment runs to (near) the end of the track, don't seek past it —
      // just advance to the next track instead of landing in dead air
      if (dur && seg.end >= dur - 1) {
        nextTrack(true);
      } else {
        Player.yt.seekTo(seg.end, true);
        toast(`⏩ Skipped ${seg.category.replace(/_/g, ' ')} (SponsorBlock)`);
      }
    }
  }
  const pct = dur ? (cur / dur) * 100 : 0;
  $('#mini-progress-fill').style.width = pct + '%';
  const knob = $('.pb-knob');
  if (knob) knob.style.left = pct + '%';
  $('#mini-cur').textContent = fmtTime(cur);
  $('#mini-dur').textContent = fmtTime(dur);
  if (!isPreviewing() && !seekDragging) {
    $('#np-range').value = dur ? Math.round((cur / dur) * 1000) : 0;
    $('#np-cur').textContent = fmtTime(cur);
    $('#np-dur').textContent = fmtTime(dur);
  }
  if (!isPreviewing()) updateLyricHighlight(cur);
  syncFloatProgress(pct);
  if (Player.floatOn) drawPipFrame(); // reads current time itself; no arg needed
}, 400);

function renderPlayButtons() {
  const actuallyPlaying = activeIsPlaying();
  const preview = isPreviewing();
  $('#mini-play').innerHTML = icon(actuallyPlaying ? 'i-pause' : 'i-play');
  $('#np-play').innerHTML = icon(!preview && actuallyPlaying ? 'i-pause' : 'i-play');
  const pn = $('#np-playnext');
  const qa = $('#np-queueadd');
  if (pn) pn.classList.toggle('hidden', !preview);
  if (qa) qa.classList.toggle('hidden', !preview);
  syncFloatWidget();
  syncAndroidMedia();
  syncDrivingMode();
}

/* ================= SponsorBlock / votes / speed / video ================= */
let sbReqId = 0; // guards against a stale response overwriting a newer song's segments
async function loadSponsorBlock(videoId) {
  const myReq = ++sbReqId;
  Player.sbSegments = [];
  if (!videoId) return;
  try {
    const d = await api(`/api/sponsorblock?videoId=${encodeURIComponent(videoId)}`);
    // a newer song started while we were fetching — drop this response
    if (myReq !== sbReqId) return;
    if (!Player.current || Player.current.videoId !== videoId) return;
    Player.sbSegments = Array.isArray(d.segments) ? d.segments : [];
    if (Player.sbSegments.length && Player.sbEnabled) toast(`SponsorBlock: ${Player.sbSegments.length} segment(s) will be skipped`);
  } catch {}
}
const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];
function cycleSpeed() {
  const i = SPEEDS.indexOf(Player.speed);
  Player.speed = SPEEDS[(i + 1) % SPEEDS.length];
  if (Player.yt && Player.ready) Player.yt.setPlaybackRate(Player.speed);
  const la = localAudio();
  if (la) la.playbackRate = Player.speed;
  $('#np-speed span').textContent = Player.speed + '×';
  persistQueue();
  toast(`Speed: ${Player.speed}×`);
}
function toggleSB() {
  Player.sbEnabled = !Player.sbEnabled;
  store.set('sb_on', Player.sbEnabled);
  $('#np-sb').classList.toggle('on', Player.sbEnabled);
  syncNpMore();
  toast(Player.sbEnabled ? 'SponsorBlock on' : 'SponsorBlock off');
}
function toggleAutoplay() {
  Player.autoplay = !Player.autoplay;
  store.set('autoplay', Player.autoplay);
  if (Player.autoplay) {
    // turning on: build a radio queue for the current song if there's none yet
    const hasRadio = Player.queue.some((q, i) => i > Player.index && !q._user);
    if (Player.current && !hasRadio && !Player.cued) fetchQueue(Player.current);
  } else {
    // turning off: drop upcoming radio tracks, keep the user's manual queue
    const kept = Player.queue.filter((q, i) => i <= Player.index || q._user);
    Player.index = kept.indexOf(Player.current);
    if (Player.index < 0) Player.index = 0;
    Player.queue = kept;
    renderQueue();
  }
  syncNpMore();
  toast(Player.autoplay ? 'Autoplay on' : 'Autoplay off');
}

/* ================= lyrics + translation ================= */
let lyricsReqId = 0; // guard against out-of-order responses on fast skips
let lyricsTransReqId = 0;
let _lyricsTranslating = false;

function updateLyricsTransButton() {
  const btn = $('#lyrics-trans-btn');
  const lbl = $('#lyrics-trans-label');
  if (!btn || !lbl) return;
  const tl = Player.lyricsLang || '';
  btn.classList.toggle('on', !!tl);
  if (_lyricsTranslating) {
    lbl.textContent = t('translating');
  } else if (tl) {
    lbl.textContent = langInfo(tl).name;
  } else {
    lbl.textContent = t('translate');
  }
}

function setLyricsTranslationLang(code) {
  Player.lyricsLang = code || '';
  store.set('lyrics_tl', Player.lyricsLang);
  Player.lyrics.translatedLines = null;
  Player.lyrics.translatedPlain = null;
  Player.lyrics.translatedLang = '';
  updateLyricsTransButton();
  if (!Player.lyricsLang) {
    renderLyrics();
    return;
  }
  translateActiveLyrics();
}

async function translateActiveLyrics() {
  const target = Player.lyricsLang;
  const L = Player.lyrics;
  if (!target || (!L.lines.length && !L.plain)) {
    updateLyricsTransButton();
    return;
  }
  if (L.translatedLang === target && (L.translatedLines || L.translatedPlain)) {
    updateLyricsTransButton();
    renderLyrics();
    return;
  }
  const myReq = ++lyricsTransReqId;
  const songId = Player.current && Player.current.videoId;
  _lyricsTranslating = true;
  updateLyricsTransButton();
  try {
    const srcLines = L.lines.length
      ? L.lines.map((l) => l.text || '')
      : String(L.plain || '').split('\n');
    const tr = await translateLinesReliable(srcLines, target);
    if (myReq !== lyricsTransReqId) return;
    if (songId && Player.current && Player.current.videoId !== songId) return;
    if (L.lines.length) {
      L.translatedLines = tr;
      L.translatedPlain = null;
    } else {
      L.translatedPlain = tr;
      L.translatedLines = null;
    }
    L.translatedLang = target;
  } catch {
    if (myReq !== lyricsTransReqId) return;
    toast(t('translate_failed'));
  } finally {
    if (myReq === lyricsTransReqId) {
      _lyricsTranslating = false;
      updateLyricsTransButton();
      renderLyrics();
    }
  }
}

const LYRIC_ARTIST_NOISE_RE = /^(lagu|song|video|single|ep|album|track|playlist|artist|artis|music|musik|\d{1,2}[:.]\d{2}(?:[:.]\d{2})?|\d{4})$/i;
function extractLyricsArtist(song) {
  if (!song) return '';
  const candidates = [];
  if (Array.isArray(song.artists) && song.artists.length) {
    for (const a of song.artists) if (a && a.name) candidates.push(a.name);
  }
  for (const raw of [song.artist, song.subtitle]) {
    if (!raw) continue;
    for (const part of String(raw).split(/\s*[•·]\s*/)) candidates.push(part);
  }
  for (const c of candidates) {
    const clean = String(c || '').replace(/\s*-\s*topic$/i, '').trim();
    if (!clean || looksLikePlays(clean) || LYRIC_ARTIST_NOISE_RE.test(clean)) continue;
    return clean;
  }
  return '';
}

async function loadLyrics(song, { silent = false, customTitle = null, customArtist = null } = {}) {
  if (!song) return;
  const myReq = ++lyricsReqId;
  const durationSec = Math.round(activeDuration() || 0);
  Player._lyricsDur = durationSec;
  const artist = customArtist !== null ? customArtist : extractLyricsArtist(song);
  const title = customTitle !== null ? customTitle : (displayTitle(song.title) || song.title);
  const isManual = customTitle !== null || customArtist !== null;
  const isOff = isOfflineSong(song);
  if (!silent && (isManual || (!Player.lyrics.synced && !Player.lyrics.plain))) {
    $('#lyrics-container').innerHTML = `<div class="lyrics-empty">${esc(t('looking_lyrics'))}</div>`;
  }
  try {
    const qs = `title=${encodeURIComponent(title)}&artist=${encodeURIComponent(artist)}&duration=${durationSec}` +
      (isManual || isOff ? '' : `&browseId=${encodeURIComponent(Player.lyricsBrowseId || '')}&videoId=${encodeURIComponent(song.videoId || '')}`);
    const d = await api(`/api/lyrics?${qs}`);
    if (myReq !== lyricsReqId) return; // a newer request superseded us
    // never downgrade on automatic retry: keep existing synced lyrics if the retry found less
    if (!isManual && Player.lyrics.synced && !d.synced) return;
    Player.lyrics = { ...d, lines: d.synced ? parseLRC(d.synced) : [], translatedLines: null, translatedPlain: null, translatedLang: '' };
  } catch {
    if (myReq !== lyricsReqId) return;
    if (isManual || (!Player.lyrics.synced && !Player.lyrics.plain)) {
      Player.lyrics = { synced: null, plain: null, source: null, lines: [], translatedLines: null, translatedPlain: null, translatedLang: '' };
    }
  }
  renderLyrics();
  if (Player.lyricsLang && (Player.lyrics.lines.length || Player.lyrics.plain)) {
    translateActiveLyrics();
  }
}
/* retry once the real duration is known (player loaded after first attempt),
   or when the first attempt found nothing */
function maybeRetryLyrics() {
  const s = Player.current;
  if (!s || !Player.yt || !Player.ready || !Player.yt.getDuration) return;
  const dur = Math.round(Player.yt.getDuration() || 0);
  if (!dur) return;
  const noLyrics = !Player.lyrics.synced && !Player.lyrics.plain;
  const durChanged = Math.abs(dur - (Player._lyricsDur || 0)) > 2;
  if ((noLyrics || (durChanged && !Player.lyrics.synced)) && !Player._lyricsRetried) {
    Player._lyricsRetried = true;
    loadLyrics(s, { silent: true });
  }
}
function parseLRC(lrc) {
  const lines = [];
  for (const raw of String(lrc || '').split('\n')) {
    const m = raw.match(/\[(\d+):(\d+)(?:[.:](\d+))?\](.*)/);
    if (!m) continue;
    const frac = m[3] ? Number(`0.${m[3]}`) : 0;
    lines.push({ t: parseInt(m[1], 10) * 60 + parseInt(m[2], 10) + frac, text: (m[4] || '').trim() });
  }
  return lines.sort((a, b) => a.t - b.t);
}
function renderLyrics() {
  const c = $('#lyrics-container');
  const src = $('#lyrics-source');
  const L = Player.lyrics;
  const hasTr = !!(Player.lyricsLang && L.translatedLang === Player.lyricsLang);
  if (L.lines.length) {
    c.innerHTML = L.lines.map((l, i) => {
      const tr = hasTr && L.translatedLines && L.translatedLines[i] ? String(L.translatedLines[i]).trim() : '';
      const showTr = tr && tr.toLowerCase() !== String(l.text || '').trim().toLowerCase();
      return `<div class="lyric-line" data-i="${i}" data-t="${l.t}"><span class="lyric-orig">${esc(l.text) || '♪'}</span>${showTr ? `<span class="lyric-tr">${esc(tr)}</span>` : ''}</div>`;
    }).join('');
    $$('.lyric-line', c).forEach((el) => el.addEventListener('click', () => {
      activeSeekTo(Math.max(0, parseFloat(el.dataset.t) - getLyricsOffset()));
      userPlay();
    }));
  } else if (L.plain) {
    if (hasTr && Array.isArray(L.translatedPlain)) {
      const origLines = String(L.plain).split('\n');
      c.innerHTML = `<div class="lyric-plain">${origLines.map((orig, i) => {
        const clean = orig.trim();
        if (!clean) return '<div class="lyric-plain-gap"></div>';
        const tr = String(L.translatedPlain[i] || '').trim();
        const showTr = tr && tr.toLowerCase() !== clean.toLowerCase();
        return `<div class="lyric-plain-row"><span class="lyric-plain-orig">${esc(clean)}</span>${showTr ? `<span class="lyric-plain-tr">${esc(tr)}</span>` : ''}</div>`;
      }).join('')}</div>`;
    } else {
      c.innerHTML = `<div class="lyric-plain">${esc(L.plain)}</div>`;
    }
  } else {
    const cur = Player.current;
    const defQ = cur ? `${displayTitle(cur.title) || cur.title} ${extractLyricsArtist(cur)}`.trim() : '';
    c.innerHTML = `<div class="lyrics-empty">${esc(t('no_lyrics_found'))}<br><br>
      <form id="lyrics-manual-form" class="lyrics-manual-form" action="javascript:void(0)">
        <input id="lyrics-manual-inp" type="search" enterkeyhint="search" value="${esc(defQ)}" placeholder="Judul lagu - Artis…" autocomplete="off" />
        <button type="submit" class="pill-btn">${icon('i-search')}<span>${esc(t('nav_search'))}</span></button>
      </form>
      <div style="margin-top:12px"><button class="pill-btn" id="lyrics-retry">${icon('i-repeat')}<span>${esc(t('try_again'))}</span></button></div></div>`;
    const rb = $('#lyrics-retry', c);
    if (rb) rb.addEventListener('click', () => {
      Player._lyricsRetried = false;
      loadLyrics(Player.current);
    });
    const mf = $('#lyrics-manual-form', c);
    if (mf) mf.addEventListener('submit', (e) => {
      e.preventDefault();
      const val = ($('#lyrics-manual-inp', c)?.value || '').trim();
      if (!val || !Player.current) return;
      const parts = val.split(/\s*[-–—]\s*/);
      const customTitle = parts[0] || val;
      const customArtist = parts.length > 1 ? parts.slice(1).join(' ') : '';
      loadLyrics(Player.current, { customTitle, customArtist });
    });
  }
  const trNote = hasTr ? ` · ${t('lyrics_translating_note')} ${langInfo(Player.lyricsLang).name}` : '';
  src.textContent = L.source ? `${t('lyrics_by')} ${L.source}${trNote}` : (hasTr ? `${t('lyrics_translating_note')} ${langInfo(Player.lyricsLang).name}` : '');
  syncLyricsOffsetUI();
  lastLyricIdx = -1;
  if (L.lines.length) {
    $('#np-lyric-preview').textContent = '';
    syncFloatLyric('');
  } else if (L.plain) {
    const first = String(L.plain).split('\n').map((x) => x.trim()).find(Boolean) || '';
    $('#np-lyric-preview').textContent = first;
    syncFloatLyric(first);
  } else {
    $('#np-lyric-preview').textContent = '';
    syncFloatLyric('');
  }
}
let lastLyricIdx = -1;
function updateLyricHighlight(cur) {
  const L = Player.lyrics;
  if (!L.lines.length) return;
  const adj = cur + getLyricsOffset();
  let idx = -1;
  for (let i = 0; i < L.lines.length; i++) { if (adj >= L.lines[i].t - 0.2) idx = i; else break; }
  if (idx === lastLyricIdx) return;
  lastLyricIdx = idx;
  const c = $('#lyrics-container');
  $$('.lyric-line', c).forEach((el, i) => {
    el.classList.toggle('active', i === idx);
    el.classList.toggle('past', i < idx);
  });
  const active = c.querySelector('.lyric-line.active');
  if (active && $('#np-lyrics').classList.contains('active')) active.scrollIntoView({ block: 'center', behavior: 'smooth' });
  const line = idx >= 0 ? L.lines[idx].text : '';
  const tr = idx >= 0 && Player.lyricsLang && L.translatedLang === Player.lyricsLang && L.translatedLines ? (L.translatedLines[idx] || '') : '';
  const preview = tr && tr.toLowerCase() !== line.toLowerCase() ? `${line} — ${tr}` : line;
  $('#np-lyric-preview').textContent = preview;
  syncFloatLyric(preview);
}

/* ================= now playing UI ================= */
function renderNowPlaying() {
  const mini = Player.current;
  const np = Player.pending || Player.current;
  if (mini) {
    $('#mini-art').src = mini.thumbnail || '';
    const mt = $('#mini-title');
    const ma = $('#mini-artist');
    const title = displayTitle(mini.title) || mini.title || '';
    mt.textContent = title;
    mt.title = title;
    const artist = mini.artist || mini.subtitle || '';
    ma.textContent = artist;
    ma.title = artist;
    ma.classList.toggle('linkish', !!(songArtistBrowseId(mini) || artist.trim()));
    coverAccent(mini.thumbnail || ''); // tint the player bar from the playing track's art
  } else {
    coverAccent('');
  }
  if (!np) return;
  $('#np-art').src = safeCover(np.thumbnail) || COVER_PH;
  $('#np-title').textContent = np.title;
  const artEl = $('#np-artist');
  artEl.textContent = np.artist || np.subtitle || '';
  artEl.classList.toggle('linkish', !!(songArtistBrowseId(np) || (np.artist || '').trim()));
  $('#np-bg').style.backgroundImage = np.thumbnail ? `url("${np.thumbnail}")` : 'none';
  npAccent(np.thumbnail || ''); // tint the Now Playing screen from the displayed track
  syncFloatWidget();
  syncDrivingMode();
}
function updateLikeButtons() {
  const mini = Player.current;
  const np = Player.pending || Player.current;
  const miniLiked = mini && Library.isFav(mini.videoId);
  const npLiked = np && Library.isFav(np.videoId);
  $('#mini-like').innerHTML = icon(miniLiked ? 'i-heart-f' : 'i-heart-o');
  $('#mini-like').classList.toggle('liked', !!miniLiked);
  $('#np-like').innerHTML = icon(npLiked ? 'i-heart-f' : 'i-heart-o') + `<span>${npLiked ? 'Favorited' : t('favorite')}</span>`;
  $('#np-like').classList.toggle('liked', !!npLiked);
  syncDrivingMode();
  renderSidebarLibrary();
}
function renderSideQueue() {
  const el = $('#side-queue');
  const clr = $('#side-q-clear');
  if (!el) return;
  const n = userQueueCount();
  if (clr) clr.classList.toggle('hidden', n === 0);
  if (!Player.current) {
    el.innerHTML = '<div class="sq-empty">Play a song, then tap the queue icon to add tracks here.</div>';
    return;
  }
  const upcoming = [];
  Player.queue.forEach((q, i) => { if (i > Player.index) upcoming.push({ q, i }); });
  const user = upcoming.filter((x) => x.q._user);
  const now = Player.current;
  let html = `<div class="sq-sec">Now playing</div>
    <button type="button" class="sq-row now" data-qi="${Player.index}">
      ${coverHTML(now.thumbnail, 'sq')}
      <span class="sq-meta"><span class="sq-t">${esc(now.title)}</span><br><span class="sq-s">${esc(now.artist || now.subtitle || '')}</span></span>
    </button>`;
  if (user.length) {
    html += `<div class="sq-sec">Your queue · ${user.length}</div>`;
    html += user.map(({ q, i }, n) => `<button type="button" class="sq-row" data-qi="${i}">
      <span class="sq-n">${n + 1}</span>
      ${coverHTML(q.thumbnail, 'sq')}
      <span class="sq-meta"><span class="sq-t">${esc(q.title)}</span><br><span class="sq-s">${esc(q.artist || q.subtitle || '')}</span></span>
    </button>`).join('');
  } else {
    html += `<div class="sq-empty">Your queue is empty. Tap ${icon('i-queue')} on a song.</div>`;
  }
  el.innerHTML = html;
  $$('.sq-row', el).forEach((b) => b.addEventListener('click', () => {
    const idx = Number(b.dataset.qi);
    if (!Number.isFinite(idx) || idx < 0) return;
    if (idx === Player.index) {
      openNowPlaying();
      switchNPTab('player');
      return;
    }
    Player.index = idx;
    startCurrent();
  }));
}
function updateQueueTab() {
  const n = userQueueCount();
  const qLbl = t('tab_queue');
  $$('.np-tab').forEach((tab) => {
    if (tab.dataset.nptab !== 'queue') return;
    const ic = tab.querySelector('svg');
    tab.innerHTML = (ic ? ic.outerHTML : icon('i-queue')) + `<span>${esc(n ? `${qLbl} · ${n}` : qLbl)}</span>`;
  });
  [$('#mini-queue'), $('#mini-queue-m')].forEach((b) => {
    if (!b) return;
    b.classList.toggle('has-q', n > 0);
    b.title = n ? `${qLbl} · ${n}` : qLbl;
  });
}
function renderQueue() {
  updateQueueTab();
  renderSideQueue();
  persistQueue();
  const el = $('#queue-list');
  if (!el) return;
  if (!Player.queue.length) {
    el.innerHTML = `<div class="q-empty">
      <div class="q-empty-title">Queue is empty</div>
      <div class="q-empty-s">Tap the queue icon on any song to add it here. Songs you add play before radio.</div>
    </div>`;
    persistQueue();
    return;
  }
  const upcoming = [];
  Player.queue.forEach((q, i) => { if (i > Player.index) upcoming.push({ q, i }); });
  const user = upcoming.filter((x) => x.q._user);
  const radio = upcoming.filter((x) => !x.q._user);
  const now = Player.current;
  let html = '';
  if (Player.context) {
    html += `<div class="q-context">Playing from <b>${esc(Player.context)}</b></div>`;
  }
  html += `<div class="q-note">${Player.autoplay ? 'Your queue plays first. Radio fills in after.' : 'Your queue plays first. Autoplay is off, so playback stops when it ends.'}</div>`;
  if (now) {
    html += `<div class="q-head">Now playing</div>${trackRowHTML({ ...now, qi: Player.index }, true)}`;
  }
  if (user.length) {
    html += `<div class="q-head q-head-row"><span>Your queue · ${user.length}</span><button type="button" class="q-clear" id="q-clear">Clear</button></div>`;
    html += user.map(({ q, i }, n) => {
      const up = n === 0 ? ' disabled' : '';
      const dn = n === user.length - 1 ? ' disabled' : '';
      return trackRowHTML({ ...q, qi: i, qn: n + 1 }, false,
        `<button class="tbtn btn-qup" data-qi="${i}" title="Move up"${up}>${icon('i-chev-up')}</button>` +
        `<button class="tbtn btn-qdn" data-qi="${i}" title="Move down"${dn}>${icon('i-chev-down')}</button>` +
        `<button class="tbtn btn-qrm" data-qi="${i}" title="Remove from queue">${icon('i-x')}</button>`);
    }).join('');
  } else {
    html += `<div class="q-head">Your queue</div><div class="q-hint">Nothing queued yet — tap the queue icon on a song, or Play next on Now Playing.</div>`;
  }
  if (radio.length) {
    html += `<div class="q-head">From radio · ${radio.length}</div>`;
    html += radio.map(({ q, i }) => trackRowHTML({ ...q, qi: i, qRadio: true }, false)).join('');
  }
  el.innerHTML = html;
  $$('.track', el).forEach((row) => {
    let it;
    try { it = JSON.parse(row.dataset.item); } catch { return; }
    row.addEventListener('click', (e) => {
      if (e.target.closest('.tbtn')) return;
      const idx = Number(row.dataset.qi);
      if (Number.isFinite(idx) && idx >= 0) { Player.index = idx; startCurrent(); }
    });
    const favBtn = $('.btn-fav', row);
    if (favBtn) favBtn.addEventListener('click', (e) => { e.stopPropagation(); Library.toggleFav(songFromItem(it)); favBtn.innerHTML = icon(Library.isFav(it.videoId) ? 'i-heart-f' : 'i-heart-o'); });
    const addBtn = $('.btn-addpl', row);
    if (addBtn) addBtn.addEventListener('click', (e) => { e.stopPropagation(); openAddToPlaylist(songFromItem(it)); });
    const qBtn = $('.btn-queue', row);
    if (qBtn) qBtn.addEventListener('click', (e) => { e.stopPropagation(); queueSong(songFromItem(it)); });
    const dlBtn = $('.btn-dl', row);
    if (dlBtn) dlBtn.addEventListener('click', (e) => { e.stopPropagation(); downloadSong(songFromItem(it)); });
    const moreBtn = $('.btn-more', row);
    if (moreBtn) moreBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const qi = Number(row.dataset.qi);
      openSongMenu(songFromItem(it), { qi: Number.isFinite(qi) ? qi : undefined });
    });
  });
  $$('.btn-qrm', el).forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); removeQueued(Number(b.dataset.qi)); }));
  $$('.btn-qup', el).forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); moveQueued(Number(b.dataset.qi), -1); }));
  $$('.btn-qdn', el).forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); moveQueued(Number(b.dataset.qi), 1); }));
  if (window.matchMedia('(min-width: 861px)').matches) {
    $$('.track.q-user', el).forEach((row) => {
      row.draggable = true;
      row.addEventListener('dragstart', (e) => {
        e.dataTransfer.setData('text/plain', row.dataset.qi);
        e.dataTransfer.effectAllowed = 'move';
        row.classList.add('dragging');
      });
      row.addEventListener('dragend', () => row.classList.remove('dragging'));
      row.addEventListener('dragover', (e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; row.classList.add('drag-over'); });
      row.addEventListener('dragleave', () => row.classList.remove('drag-over'));
      row.addEventListener('drop', (e) => {
        e.preventDefault();
        row.classList.remove('drag-over');
        const from = Number(e.dataTransfer.getData('text/plain'));
        const to = Number(row.dataset.qi);
        if (!Number.isFinite(from) || !Number.isFinite(to) || from === to) return;
        if (from <= Player.index || to <= Player.index) return;
        if (!Player.queue[from] || !Player.queue[from]._user || !Player.queue[to] || !Player.queue[to]._user) return;
        const [item] = Player.queue.splice(from, 1);
        Player.queue.splice(to, 0, item);
        renderQueue();
      });
    });
  }
  const clr = $('#q-clear', el);
  if (clr) clr.addEventListener('click', clearUserQueue);
  persistQueue();
}
async function loadRelated(force = false) {
  const el = $('#related-list');
  if (!el) return;
  const song = Player.current;
  if (!song) { el.innerHTML = '<div class="loading-note">Play a song first</div>'; return; }
  if (Player._relatedLoaded && !force) return;
  Player._relatedLoaded = true;
  el.innerHTML = '<div class="loading-note">Loading…</div>';

  const vid = song.videoId;
  const sameSong = () => Player.current && Player.current.videoId === vid;

  for (let i = 0; i < 16 && !Player.relatedBrowseId && sameSong(); i++) {
    await new Promise((r) => setTimeout(r, 300));
    if (!Player._queueFetching && i >= 3 && !Player.relatedBrowseId) break;
  }
  if (!sameSong()) { Player._relatedLoaded = false; return; }

  const renderFail = () => {
    Player._relatedLoaded = false;
    el.innerHTML = `<div class="loading-note">Couldn't load related content<br><br>
      <button class="pill-btn" id="related-retry">${icon('i-repeat')}<span>Try again</span></button></div>`;
    const rb = $('#related-retry', el);
    if (rb) rb.addEventListener('click', () => loadRelated(true));
  };

  const paint = (html) => {
    if (!sameSong()) { Player._relatedLoaded = false; return false; }
    el.innerHTML = html;
    bindItems(el);
    return true;
  };

  if (Player.relatedBrowseId) {
    try {
      const d = await api(`/api/related?browseId=${encodeURIComponent(Player.relatedBrowseId)}`);
      if (d.sections && d.sections.length) {
        paint(relatedSectionsHTML(d.sections));
        return;
      }
    } catch {}
  }
  if (!sameSong()) { Player._relatedLoaded = false; return; }

  try {
    const d = await api(`/api/next?videoId=${encodeURIComponent(vid)}`);
    if (!sameSong()) { Player._relatedLoaded = false; return; }
    if (d.relatedBrowseId) Player.relatedBrowseId = d.relatedBrowseId;
    if (Player.relatedBrowseId) {
      try {
        const rel = await api(`/api/related?browseId=${encodeURIComponent(Player.relatedBrowseId)}`);
        if (rel.sections && rel.sections.length) {
          paint(relatedSectionsHTML(rel.sections));
          return;
        }
      } catch {}
    }
    const items = (d.queue || [])
      .filter((q) => q.videoId && q.videoId !== vid)
      .slice(0, 25)
      .map((q) => ({ type: 'song', videoId: q.videoId, title: q.title, subtitle: q.artist, thumbnail: q.thumbnail, duration: q.duration, artists: q.artists }));
    if (items.length) {
      paint(shelfHTML({ title: 'Similar songs', items, list: true }));
      return;
    }
  } catch {}
  if (sameSong()) renderFail();
}

/* ================= download (via converter service, direct save) ================= */
const activeDownloads = new Set();
// carries a user-facing reason so the catch can show it verbatim
class DownloadError extends Error {}
function downloadFilename(song) {
  const t = displayTitle(song && song.title) || 'track';
  const a = String((song && song.artist) || '').split(',')[0].trim();
  const raw = (a ? `${a} - ${t}` : t).replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim();
  return `${raw.slice(0, 80) || 'track'}.mp3`;
}
function clickDownload(href, name) {
  const aEl = document.createElement('a');
  aEl.href = href;
  aEl.download = name || '';
  aEl.target = '_blank';
  aEl.rel = 'noopener noreferrer';
  document.body.appendChild(aEl);
  aEl.click();
  aEl.remove();
}
async function downloadSong(song) {
  if (!song || !song.videoId) return;
  if (isOfflineSong(song)) { toast('Lagu ini sudah tersimpan offline di perangkat'); return; }
  if (activeDownloads.has(song.videoId)) { toast('Already downloading this song…'); return; }
  activeDownloads.add(song.videoId);
  toast(`Preparing "${song.title}" (320kbps MP3)…`);
  try {
    let st;
    try {
      const r = await fetch(`/api/download-start?videoId=${encodeURIComponent(song.videoId)}`);
      const body = await r.json().catch(() => ({}));
      if (!r.ok) {
        // backend forwards the converter's own reason in `error`
        throw new DownloadError(body.error ? `Download unavailable: ${body.error}` : 'The converter is unavailable right now. Try again later.');
      }
      st = body;
    } catch (e) {
      if (e instanceof DownloadError) throw e;
      throw new DownloadError('The converter is unavailable right now. Try again later.');
    }
    if (!st || !st.progressUrl) throw new DownloadError('This song can’t be converted right now.');

    let url = null;
    let lastProg = -1;
    let failReason = '';
    // ~4 min: 96 polls × 2.5s. Longer tracks / busy servers need the headroom.
    for (let i = 0; i < 96; i++) {
      if (i) await new Promise((r) => setTimeout(r, 2500));
      let p;
      try {
        p = await api(`/api/download-progress?progressUrl=${encodeURIComponent(st.progressUrl)}`);
      } catch {
        continue; // transient network hiccup — keep polling
      }
      if (p.done && p.url) { url = p.url; break; }
      if (p.failed) { failReason = String(p.text || '').trim(); break; } // converter gave up
      const raw = Number(p.progress) || 0;
      const pct = Math.min(99, Math.max(0, Math.round(raw / 10)));
      if (pct !== lastProg) {
        lastProg = pct;
        toast(pct <= 5 && p.text ? String(p.text) : `Converting "${song.title}"… ${pct}%`);
      }
    }
    if (!url) {
      throw new DownloadError(failReason
        ? `Download failed: ${failReason}`
        : 'Download timed out — the converter took too long. Try again.');
    }

    toast(`Downloading "${song.title}"…`);
    const name = downloadFilename(song);
    try {
      const r = await fetch(url, { mode: 'cors' });
      if (!r.ok) throw new Error('fetch');
      const blob = await r.blob();
      const obj = URL.createObjectURL(blob);
      clickDownload(obj, name);
      setTimeout(() => URL.revokeObjectURL(obj), 8000);
    } catch {
      // cross-origin fetch blocked by CORS — hand the direct URL to the browser,
      // which downloads it natively
      clickDownload(url, name);
    }
    toast('Download started');
  } catch (e) {
    toast(e instanceof DownloadError ? e.message : 'Download failed — try again later');
  } finally {
    activeDownloads.delete(song.videoId);
  }
}

/* ================= rendering helpers ================= */
function looksLikePlays(s) {
  return /pemutaran|plays|ditonton|views|x ditonton/i.test(String(s || ''));
}
function normalizeDuration(s) {
  const t = String(s || '').trim();
  if (/^\d{1,2}(\.\d{2}){1,2}$/.test(t)) return t.replace(/\./g, ':');
  return t;
}
function displayTitle(t) {
  const raw = String(t || '').trim();
  if (!raw) return '';
  const cleaned = raw
    .replace(/\s*[\(\[]\s*official\s*(hd\s*)?(4k\s*)?(music\s*)?(lyric(s)?\s*)?(audio|video|visualizer|mv)[^\)\]]*[\)\]]/gi, '')
    .replace(/\s*[\(\[]\s*(official\s*)?(hd\s*)?(music\s*)?(lyric(s)?\s*)?(audio|video|visualizer|mv)[^\)\]]*[\)\]]/gi, '')
    .replace(/\s*[\(\[]\s*(official\s*)?(4k|hd|hq|8d(?:\s*audio)?|1080p|720p)\s*[\)\]]/gi, '')
    .replace(/\s*-\s*(official|lyric(s)?|audio|video|visualizer|topic).*$/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
  return cleaned || raw;
}
function normalizeSong(s) {
  if (!s) return s;
  return { ...s, title: displayTitle(s.title) };
}
function songFromItem(it) {
  const artists = it.artists || [];
  const artistBrowseId = it.artistBrowseId || (artists[0] && artists[0].browseId) || '';
  const fromArr = artists.map((a) => a.name).filter(Boolean).join(', ');
  const artist = fromArr || it.artist || (looksLikePlays(it.subtitle) ? '' : (it.subtitle || ''));
  return normalizeSong({
    videoId: it.videoId, title: it.title,
    artist,
    artistBrowseId,
    thumbnail: it.thumbnail, duration: normalizeDuration(it.duration), playlistId: it.playlistId,
  });
}
const COVER_PH = 'data:image/svg+xml,' + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80"><rect width="80" height="80" fill="#242424"/><path fill="#6a6a6a" d="M32 24v26.6a7 7 0 1 0 4 6.4V32h14V24H32z"/></svg>'
);
function safeCover(src) {
  const u = String(src || '').trim();
  if (!u || u === 'undefined' || u === 'null' || u === 'about:blank') return '';
  return u;
}
function coverHTML(src, kind = '') {
  const u = safeCover(src);
  if (!u) return `<div class="art-ph${kind ? ' art-ph-' + kind : ''}">${icon('i-note')}</div>`;
  return `<img loading="lazy" src="${esc(u)}" alt="">`;
}
function cardHTML(it) {
  const cls = it.type === 'artist' ? 'card artist' : 'card';
  return `<div class="${cls}" data-item='${esc(JSON.stringify(it))}'>
    <div class="art">${coverHTML(it.thumbnail)}<div class="play-ov">${icon('i-play')}</div></div>
    <div class="t">${esc(it.title)}</div><div class="s">${esc(it.subtitle || '')}</div>
  </div>`;
}
function trackRowHTML(it, playing = false, extraBtn = '') {
  const qi = it.qi != null ? ` data-qi="${it.qi}"` : '';
  const pl = it.plId ? ` data-pl="${esc(it.plId)}" data-pi="${it.plIndex}"` : '';
  const qn = it.qn ? `<span class="q-num">${it.qn}</span>` : '';
  const tn = it.tn != null
    ? `<span class="t-num"><span class="t-num-n">${it.tn}</span><span class="t-num-play" aria-hidden="true">${icon('i-play')}</span></span>`
    : '';
  const cls = `track${playing ? ' playing' : ''}${it.qRadio ? ' q-radio' : ''}${it.qn ? ' q-user' : ''}${it.plId ? ' pl-track' : ''}`;
  return `<div class="${cls}"${qi}${pl} data-item='${esc(JSON.stringify(it))}'>
    <span class="eq" aria-hidden="true"><i></i><i></i><i></i></span>
    ${tn}${qn}
    ${coverHTML(it.thumbnail, 'track')}
    <div class="tmeta"><div class="tt">${esc(displayTitle(it.title))}</div><div class="ts">${esc(it.artist || it.subtitle || '')}</div></div>
    <span class="tdur">${it.duration ? esc(it.duration) : ''}</span>
    <button class="tbtn btn-fav" title="Favorite">${icon(Library.isFav(it.videoId) ? 'i-heart-f' : 'i-heart-o')}</button>
    <button class="tbtn btn-queue" title="Add to queue">${icon('i-queue')}</button>
    <button class="tbtn btn-addpl" title="Add to playlist">${icon('i-plus')}</button>
    <button class="tbtn btn-dl" title="Download">${icon('i-download')}</button>
    <button class="tbtn btn-more" title="More">${icon('i-more')}</button>
    ${extraBtn}
  </div>`;
}
function trackHeadHTML() {
  return `<div class="track-head" aria-hidden="true"><span class="th-n">#</span><span class="th-t">Title</span><span class="th-d">Time</span></div>`;
}
function quickCardHTML(it) {
  return `<button class="quick-card" data-item='${esc(JSON.stringify(it))}'>
    ${coverHTML(it.thumbnail, 'quick')}
    <span class="qc-t">${esc(it.title)}</span>
    <span class="play-ov">${icon('i-play')}</span>
  </button>`;
}
function carouselHTML(inner) {
  return `<div class="carousel-wrap">
    <button type="button" class="car-btn car-prev" aria-label="Scroll left">${icon('i-back')}</button>
    <div class="carousel">${inner}</div>
    <button type="button" class="car-btn car-next" aria-label="Scroll right">${icon('i-fwd')}</button>
  </div>`;
}
function emptyHTML(title, sub, opts = {}) {
  const ic = opts.ic || 'i-note';
  const cta = opts.label
    ? `<button type="button" class="pill-btn primary empty-cta"${opts.go ? ` data-go="${esc(opts.go)}"` : ''}${opts.act ? ` data-act="${esc(opts.act)}"` : ''}>${opts.label}</button>`
    : '';
  return `<div class="empty-block">
    <div class="empty-ic">${icon(ic)}</div>
    <div class="empty-title">${title}</div>
    <div class="empty-s">${sub}</div>
    ${cta}
  </div>`;
}
function likedCardHTML() {
  const n = Library.favorites.length;
  return `<div class="card liked-card" data-nav="#/library/favorites">
    <div class="art liked-cover">${icon('i-heart-f', 'ic liked-heart')}<div class="play-ov">${icon('i-play')}</div></div>
    <div class="t">Liked Songs</div>
    <div class="s">${n} song${n === 1 ? '' : 's'}</div>
  </div>`;
}
/* Shared Spotify-style detail header (big gradient cover, huge title, actions).
   opts: { kicker, title, subtitle, cover, gradient ('liked'|'playlist'|''), actions } */
function detailHeadHTML(opts) {
  const { kicker = '', title = '', subtitle = '', cover = '', gradient = '', actions = '' } = opts || {};
  let coverHtml;
  if (safeCover(cover)) {
    coverHtml = `<img src="${esc(cover)}" alt="">`;
  } else if (gradient === 'liked') {
    coverHtml = `<div class="detail-ph liked">${icon('i-heart-f')}</div>`;
  } else {
    coverHtml = `<div class="detail-ph">${icon('i-note')}</div>`;
  }
  return `<div class="detail-head">
    ${coverHtml}
    <div class="detail-info">
      <div class="detail-kicker">${esc(kicker)}</div>
      <h1>${esc(title)}</h1>
      <div class="sub">${esc(subtitle)}</div>
      <div class="detail-actions">${actions}</div>
    </div>
  </div>`;
}
function shelfHTML(sec) {
  if (sec.list) {
    return `<div class="shelf"><div class="shelf-title">${esc(sec.title)}</div>
      <div class="track-list">${sec.items.map((i) => (i.videoId ? trackRowHTML(i) : cardHTML(i))).join('')}</div></div>`;
  }
  return `<div class="shelf"><div class="shelf-title">${esc(sec.title)}</div>
    ${carouselHTML(sec.items.map(cardHTML).join(''))}</div>`;
}
function bindCarousels(root) {
  $$('.carousel-wrap', root).forEach((wrap) => {
    const sc = $('.carousel', wrap);
    const prev = $('.car-prev', wrap);
    const next = $('.car-next', wrap);
    if (!sc || !prev || !next) return;
    const step = () => Math.max(200, Math.floor(sc.clientWidth * 0.82));
    const sync = () => {
      const max = sc.scrollWidth - sc.clientWidth - 6;
      prev.classList.toggle('off', sc.scrollLeft <= 6);
      next.classList.toggle('off', sc.scrollLeft >= max);
    };
    prev.addEventListener('click', (e) => { e.stopPropagation(); sc.scrollBy({ left: -step(), behavior: 'smooth' }); });
    next.addEventListener('click', (e) => { e.stopPropagation(); sc.scrollBy({ left: step(), behavior: 'smooth' }); });
    sc.addEventListener('scroll', sync, { passive: true });
    requestAnimationFrame(sync);
  });
}
function bindEmptyCtas(root) {
  $$('.empty-cta', root).forEach((b) => {
    b.addEventListener('click', () => {
      if (b.dataset.act === 'newpl') openCreatePlaylist();
      else if (b.dataset.act === 'reload') location.reload();
      else if (b.dataset.go) go(b.dataset.go);
    });
  });
}
function bindItems(root) {
  $$('.card, .quick-card, .sr-top', root).forEach((el) => {
    el.addEventListener('click', () => {
      try { openItem(JSON.parse(el.dataset.item)); } catch {}
    });
  });
  $$('.track', root).forEach((el) => {
    let it;
    try { it = JSON.parse(el.dataset.item); } catch { return; }
    el.addEventListener('click', (e) => {
      if (e.target.closest('.tbtn')) return;
      if (it.browseId && (it.type === 'album' || it.type === 'playlist' || it.type === 'artist')) openItem(it);
      else if (it.videoId) openSongNowPlaying(songFromItem(it));
      else openItem(it);
    });
    const favBtn = $('.btn-fav', el);
    if (favBtn) favBtn.addEventListener('click', (e) => { e.stopPropagation(); Library.toggleFav(songFromItem(it)); favBtn.innerHTML = icon(Library.isFav(it.videoId) ? 'i-heart-f' : 'i-heart-o'); });
    const addBtn = $('.btn-addpl', el);
    if (addBtn) addBtn.addEventListener('click', (e) => { e.stopPropagation(); openAddToPlaylist(songFromItem(it)); });
    const qBtn = $('.btn-queue', el);
    if (qBtn) qBtn.addEventListener('click', (e) => { e.stopPropagation(); queueSong(songFromItem(it)); });
    const dlBtn = $('.btn-dl', el);
    if (dlBtn) dlBtn.addEventListener('click', (e) => { e.stopPropagation(); downloadSong(songFromItem(it)); });
    const moreBtn = $('.btn-more', el);
    if (moreBtn) moreBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      openSongMenu(songFromItem(it), {
        plId: it.plId || el.dataset.pl,
        plIndex: it.plIndex != null ? it.plIndex : (el.dataset.pi !== undefined && el.dataset.pi !== '' ? Number(el.dataset.pi) : undefined),
      });
    });
  });
  bindCarousels(root);
  bindEmptyCtas(root);
}
function openItem(it) {
  if (!it) return;
  const kind = it.browseType || it.type;
  const isPage = it.browseId && (kind === 'album' || kind === 'playlist' || kind === 'artist' || kind === 'browse');
  if (isPage) {
    closeNowPlaying();
    if (kind === 'artist') return go(`#/artist/${it.browseId}`);
    if (kind === 'album') return go(`#/album/${it.browseId}`);
    return go(`#/playlist/${it.browseId}${it.params ? '?params=' + encodeURIComponent(it.params) : ''}`);
  }
  if (it.watchPlaylist && it.playlistId) {
    closeNowPlaying();
    return go(`#/playlist/${String(it.playlistId).startsWith('VL') ? it.playlistId : 'VL' + it.playlistId}`);
  }
  if (it.videoId) return openSongNowPlaying(songFromItem(it));
  if (it.playlistId) {
    closeNowPlaying();
    return go(`#/playlist/${String(it.playlistId).startsWith('VL') ? it.playlistId : 'VL' + it.playlistId}`);
  }
}
function songDurLabel(s) {
  return (s && s.duration) ? String(s.duration) : '0:00';
}
function resetNpSeek(s) {
  const dur = songDurLabel(s);
  const range = $('#np-range'); if (range) range.value = 0;
  const nc = $('#np-cur'); if (nc) nc.textContent = '0:00';
  const nd = $('#np-dur'); if (nd) nd.textContent = dur;
  const lp = $('#np-lyric-preview'); if (lp) lp.textContent = '';
}
function openSongNowPlaying(song) {
  if (!song || !song.videoId) return;
  const same = Player.current && Player.current.videoId === song.videoId;
  // Picking a song plays it immediately (no preview-then-press-Play step).
  if (same) {
    Player.pending = null;
    renderNowPlaying();
    updateLikeButtons();
    renderPlayButtons();
  } else {
    playSong(song);
  }
  openNowPlaying();
  switchNPTab('player');
}

/* ================= router / views ================= */
const NAV = [
  { id: 'home', label: 'Home', icon: 'i-home-o', iconActive: 'i-home', hash: '#/home' },
  { id: 'search', label: 'Search', icon: 'i-search', iconActive: 'i-search', hash: '#/search' },
  { id: 'charts', label: 'Charts', icon: 'i-chart', iconActive: 'i-chart', hash: '#/charts' },
  { id: 'library', label: 'Your Library', icon: 'i-library', iconActive: 'i-library', hash: '#/library' },
];
function openSearchWithFocus() {
  if (window.innerWidth <= 860 && !$('#nowplaying').classList.contains('hidden')) {
    closeNowPlaying();
  }
  const view = $('#view');
  const existing = $('#search-input');
  if ((location.hash || '').startsWith('#/search') && existing) {
    existing.focus();
    try { existing.setSelectionRange(existing.value.length, existing.value.length); } catch {}
    if (window.BreAndroid && typeof window.BreAndroid.showKeyboard === 'function') {
      try { window.BreAndroid.showKeyboard(); } catch {}
    }
    return;
  }
  // Render synchronously inside the user tap gesture so mobile browsers & WebView open the soft keyboard.
  if (history.pushState) history.pushState(null, '', '#/search');
  else location.hash = '#/search';
  window.scrollTo(0, 0);
  $('#main').scrollTop = 0;
  applyTint('search');
  setActiveNav('search');
  viewSearch(view, '', null);
  const inp = $('#search-input');
  if (inp) {
    inp.focus();
    try { inp.setSelectionRange(inp.value.length, inp.value.length); } catch {}
    if (window.BreAndroid && typeof window.BreAndroid.showKeyboard === 'function') {
      try { window.BreAndroid.showKeyboard(); } catch {}
    }
  }
}
function renderNav() {
  const navBtn = (n) => `<button type="button" class="nav-item" data-id="${n.id}" data-ic="${n.icon}" data-ica="${n.iconActive}" data-hash="${n.hash}"><svg class="ic"><use href="#${n.icon}"/></svg><span>${esc(t('nav_' + n.id))}</span></button>`;
  const html = NAV.map(navBtn).join('');
  // desktop sidebar: only Home + Search + Charts (Spotify layout); library lives in its own box
  $('#nav-desktop').innerHTML = NAV.filter((n) => ['home', 'search', 'charts'].includes(n.id)).map(navBtn).join('');
  $('#nav-mobile').innerHTML = html;
  $$('#nav-desktop .nav-item, #nav-mobile .nav-item').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (btn.closest('#nav-mobile') && !$('#nowplaying').classList.contains('hidden')) {
        closeNowPlaying();
      }
      if (btn.dataset.id === 'search') openSearchWithFocus();
      else location.hash = btn.dataset.hash;
    });
  });
  renderSidebarLibrary();
}
function setActiveNav(id) {
  $$('.nav-item').forEach((el) => {
    const active = el.dataset.id === id;
    el.classList.toggle('active', active);
    const use = el.querySelector('use');
    if (use) use.setAttribute('href', '#' + (active ? el.dataset.ica : el.dataset.ic));
  });
}

/* ---- Your Library sidebar (Spotify left rail) ---- */
const LIB_FILTERS = [
  ['all', 'All'],
  ['playlist', 'Playlists'],
  ['artist', 'Artists'],
  ['album', 'Albums'],
];
function libFilter() { return store.get('lib_filter', 'all'); }
function libSort() { return store.get('lib_sort', 'recents'); } // 'recents' | 'az'
/* Build a unified, filterable, sortable list of everything in the library rail. */
function collectLibraryRows() {
  const rows = [];
  const favs = Library.favorites;
  if (favs.length) {
    rows.push({
      kind: 'playlist', name: 'Liked Songs', _order: Infinity, // Liked Songs pinned to top on Recents
      html: `<button class="lib-row" data-nav="#/library/favorites">
        <span class="lib-ph liked-ph">${icon('i-heart-f')}</span>
        <span class="lr-meta"><span class="lr-t">Liked Songs</span><br><span class="lr-s">Playlist · ${favs.length} songs</span></span>
      </button>`,
    });
  }
  Library.playlists.forEach((p, i) => rows.push({
    kind: 'playlist', name: p.name, _order: Library.playlists.length - i,
    html: `<button class="lib-row" data-nav="#/localpl/${p.id}">
      ${coverHTML(p.cover || (p.tracks[0] && p.tracks[0].thumbnail), 'lib')}
      <span class="lr-meta"><span class="lr-t">${esc(p.name)}</span><br><span class="lr-s">Playlist · ${p.tracks.length} songs</span></span>
    </button>`,
  }));
  Library.saved.forEach((it, i) => rows.push({
    kind: it.type === 'artist' ? 'artist' : it.type === 'album' ? 'album' : 'playlist',
    name: it.title || '', _order: Library.saved.length - i,
    html: `<button class="lib-row ${it.type === 'artist' ? 'round' : ''}" data-item='${esc(JSON.stringify(it))}'>
      ${coverHTML(it.thumbnail, 'lib')}
      <span class="lr-meta"><span class="lr-t">${esc(it.title)}</span><br><span class="lr-s">${it.type === 'artist' ? 'Artist' : it.type === 'album' ? 'Album' : 'Playlist'}</span></span>
    </button>`,
  }));
  return rows;
}
function renderSidebarLibrary() {
  const el = $('#lib-list');
  if (!el) return;
  const filter = libFilter();
  const sort = libSort();
  let rows = collectLibraryRows();
  const total = rows.length;
  if (filter !== 'all') rows = rows.filter((r) => r.kind === filter);
  if (sort === 'az') rows.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
  else rows.sort((a, b) => b._order - a._order); // recents: newest first, Liked Songs pinned

  // controls: filter chips + sort toggle (only when there is something to show)
  let controls = '';
  if (total) {
    controls = `<div class="lib-controls">
      <div class="lib-chips">${LIB_FILTERS.map(([id, label]) =>
        `<button type="button" class="lib-chip ${filter === id ? 'active' : ''}" data-lf="${id}">${label}</button>`).join('')}</div>
      <button type="button" class="lib-sort" id="lib-sort" title="Sort">${sort === 'az' ? 'A–Z' : 'Recents'}</button>
    </div>`;
  }

  let listHtml = rows.map((r) => r.html).join('');
  if (!total) {
    listHtml = `<div class="lib-empty"><b>Your library is empty</b><br>Like songs, save albums & artists, or open Library to create a playlist</div>`;
  } else if (!rows.length) {
    const label = (LIB_FILTERS.find(([id]) => id === filter) || [, 'items'])[1].toLowerCase();
    listHtml = `<div class="lib-empty">No ${label} in your library yet.</div>`;
  }
  el.innerHTML = controls + `<div class="lib-scroll">${listHtml}</div>`;

  $$('[data-lf]', el).forEach((b) => b.addEventListener('click', () => {
    store.set('lib_filter', b.dataset.lf === libFilter() && b.dataset.lf !== 'all' ? 'all' : b.dataset.lf);
    renderSidebarLibrary();
  }));
  const sortBtn = $('#lib-sort', el);
  if (sortBtn) sortBtn.addEventListener('click', () => {
    store.set('lib_sort', libSort() === 'az' ? 'recents' : 'az');
    renderSidebarLibrary();
  });
  $$('[data-nav]', el).forEach((b) => b.addEventListener('click', () => go(b.dataset.nav)));
  $$('[data-item]', el).forEach((b) => b.addEventListener('click', () => {
    try { openItem(JSON.parse(b.dataset.item)); } catch {}
  }));
}
const go = (hash) => { location.hash = hash; };

async function route() {
  const hash = location.hash || '#/home';
  const [path, qs] = hash.slice(2).split('?');
  const parts = path.split('/');
  const view = $('#view');
  const params = new URLSearchParams(qs || '');
  window.scrollTo(0, 0);
  $('#main').scrollTop = 0;
  view.classList.remove('view-enter');
  void view.offsetWidth;
  applyTint(parts[0] || 'home');

  try {
    if (parts[0] === '' || parts[0] === 'home') { setActiveNav('home'); await viewHome(view); }
    else if (parts[0] === 'search') { setActiveNav('search'); await viewSearch(view, decodeURIComponent(parts[1] || ''), params.get('filter')); }
    else if (parts[0] === 'charts') { setActiveNav('charts'); await viewCharts(view); }
    else if (parts[0] === 'stats') { setActiveNav('library'); viewStats(view); }
    else if (parts[0] === 'moods') { setActiveNav('moods'); await viewMoods(view); }
    else if (parts[0] === 'library') { setActiveNav('library'); viewLibrary(view, parts[1] || 'playlists'); }
    else if (parts[0] === 'album' || parts[0] === 'playlist' || parts[0] === 'artist' || parts[0] === 'browse') {
      setActiveNav('');
      await viewBrowse(view, parts[1], parts[0], params.get('params'));
    }
    else if (parts[0] === 'localpl') { setActiveNav('library'); viewLocalPlaylist(view, parts[1]); }
    else if (parts[0] === 'sharepl' && parts[1]) { setActiveNav('library'); viewSharedPlaylist(view, parts[1]); }
    else if (parts[0] === 'song' && parts[1]) { setActiveNav('home'); await viewHome(view); openSharedSong(parts[1]); }
    else {
      view.innerHTML = emptyHTML('Page not found', 'That link does not exist or the page was removed.', { label: 'Go home', go: '#/home', ic: 'i-search' });
      bindEmptyCtas(view);
    }
  } catch (e) {
    view.innerHTML = emptyHTML('Failed to load', esc(e.message || 'Something went wrong.'), { label: 'Retry', act: 'reload', ic: 'i-note' });
    bindEmptyCtas(view);
  }
  view.classList.add('view-enter');
}
window.addEventListener('hashchange', route);

const skeletonHTML = `<div class="page-title">&nbsp;</div>` + Array(3).fill(`
  <div class="shelf"><div class="skeleton" style="width:180px;height:22px;margin-bottom:12px"></div>
  <div class="carousel">${Array(6).fill('<div><div class="skeleton" style="width:160px;height:160px"></div></div>').join('')}</div></div>`).join('');

/* ---- Home ---- */
async function viewHome(view) {
  view.innerHTML = skeletonHTML;
  const now = new Date();
  const h = now.getHours();
  const greet = h < 11 ? t('good_morning') : h < 16 ? t('good_afternoon') : t('good_evening');
  applyTint(greet);
  const d = await api('/api/home');
  const hist = Library.history.slice(0, 16);
  const favs = Library.favorites.slice(0, 12);
  const pls = Library.playlists.filter((p) => p.tracks && p.tracks.length);
  const saved = Library.saved.slice(0, 12);
  let dateLine = '';
  try { dateLine = now.toLocaleDateString(currentLang(), { weekday: 'long', day: 'numeric', month: 'long' }); }
  catch { dateLine = now.toLocaleDateString('en-US', { weekday: 'long', day: 'numeric', month: 'long' }); }
  const shortLang = currentLang().split('-')[0].toUpperCase();
  const themeHref = currentTheme() === 'light' ? '#i-moon' : '#i-sun';
  const showInstall = !!_deferredInstallPrompt;
  let html = `<div class="hello-row"><div><div class="greeting">${esc(dateLine)}</div><h1 class="page-title">${esc(greet)}</h1></div><div class="hello-actions"><button type="button" id="home-install-btn" class="pwa-install-btn${showInstall ? '' : ' hidden'}" title="Install App">${icon('i-download')}<span>App</span></button><button type="button" id="home-lang-btn" class="tb-lang-btn" title="${esc(t('choose_language'))}">${icon('i-globe')}<span id="home-lang-code">${esc(shortLang)}</span></button><button type="button" id="home-theme-btn" class="tb-btn" title="Toggle theme"><svg class="ic" id="home-theme-ic"><use href="${themeHref}"/></svg></button></div></div>`;
  if (hist.length) {
    // Spotify-style: simple track rows (thumbnail + title + artist), no duration
    html += `<div class="shelf recent-shelf"><div class="shelf-title">Recently played</div>
      <div class="track-list">${hist.slice(0, 6).map((s) => trackRowHTML({ ...s, subtitle: s.artist, duration: '' })).join('')}</div></div>`;
  }
  html += `<div id="mix-slot"></div>`;
  if (hist.length > 6) {
    html += `<div class="shelf"><div class="shelf-title">Jump back in</div>${carouselHTML(hist
      .slice(6).map((s) => cardHTML({ ...s, type: 'song', subtitle: s.artist })).join(''))}</div>`;
  }
  if (favs.length) {
    html += `<div class="shelf"><div class="shelf-title">Liked songs</div>
      ${carouselHTML(favs.map((s) => cardHTML({ ...s, type: 'song', subtitle: s.artist })).join(''))}</div>`;
  }
  if (pls.length) {
    html += `<div class="shelf"><div class="shelf-title">Your playlists</div>
      ${carouselHTML(pls.map((p) => `<div class="card" data-pl="${esc(p.id)}">
        <div class="art">${coverHTML(p.cover || (p.tracks[0] && p.tracks[0].thumbnail))}<div class="play-ov">${icon('i-play')}</div></div>
        <div class="t">${esc(p.name)}</div><div class="s">${p.tracks.length} songs</div>
      </div>`).join(''))}</div>`;
  }
  if (saved.length) {
    html += `<div class="shelf"><div class="shelf-title">Saved</div>
      ${carouselHTML(saved.map(cardHTML).join(''))}</div>`;
  }
  html += d.sections.map(shelfHTML).join('');
  view.innerHTML = html;
  const hInst = $('#home-install-btn', view);
  if (hInst) hInst.addEventListener('click', triggerPwaInstall);
  const hLang = $('#home-lang-btn', view);
  if (hLang) hLang.addEventListener('click', () => openLanguageModal('app'));
  const hTheme = $('#home-theme-btn', view);
  if (hTheme) hTheme.addEventListener('click', toggleTheme);
  bindItems(view);
  $$('[data-pl]', view).forEach((el) => el.addEventListener('click', () => go(`#/localpl/${el.dataset.pl}`)));
  loadMixForYou();
}

/* "Mix for you" — personalized-feel shelf built from your listening history (no account needed) */
async function loadMixForYou() {
  const hist = Library.history;
  const seeds = [...Library.favorites, ...hist].filter((s) => s.videoId);
  if (!seeds.length) return;
  const slot = $('#mix-slot');
  if (!slot) return;
  try {
    const seed = seeds[Math.floor(Math.random() * Math.min(5, seeds.length))];
    const d = await api(`/api/next?videoId=${encodeURIComponent(seed.videoId)}`);
    const items = (d.queue || []).slice(1, 13).map((q) => ({
      type: 'song', videoId: q.videoId, title: q.title, subtitle: q.artist, thumbnail: q.thumbnail,
    }));
    if (!items.length) return;
    slot.innerHTML = shelfHTML({ title: `Mix for you · based on “${seed.title}”`, items });
    bindItems(slot);
  } catch {}
}

/* ---- Search ---- */
const SEARCH_TYPE_LABEL = { song: 'Songs', video: 'Videos', album: 'Albums', artist: 'Artists', playlist: 'Playlists', browse: 'More' };
function pushRecentSearch(q) {
  q = String(q || '').trim();
  if (!q) return;
  const list = [q, ...store.get('srec', []).filter((x) => String(x).toLowerCase() !== q.toLowerCase())].slice(0, 8);
  store.set('srec', list);
}
function removeRecentSearch(q) {
  store.set('srec', store.get('srec', []).filter((x) => x !== q));
}
function isSearchCard(it) {
  const t = it.type || it.browseType;
  return t === 'album' || t === 'playlist' || t === 'artist' || t === 'browse' || (!!it.browseId && !it.videoId);
}
function moodCardHTML(c, i) {
  const raw = String(c.color || '').trim();
  const color = /^#?[0-9a-fA-F]{3,8}$/.test(raw) ? (raw[0] === '#' ? raw : '#' + raw) : MOOD_COLORS[i % MOOD_COLORS.length];
  return `<button type="button" class="mood-card" style="--mc:${esc(color)}" data-b="${esc(c.browseId)}" data-p="${esc(c.params || '')}">${esc(c.title)}</button>`;
}
function bindMoods(root) {
  $$('.mood-card', root).forEach((el) => el.addEventListener('click', () => {
    go(`#/browse/${el.dataset.b}${el.dataset.p ? '?params=' + encodeURIComponent(el.dataset.p) : ''}`);
  }));
}
function topResultHTML(it) {
  const kind = it.type === 'artist' ? 'artist' : '';
  const cta = it.videoId ? 'Play' : 'Open';
  const ic = it.videoId ? 'i-play' : (it.type === 'artist' ? 'i-search' : 'i-fwd');
  return `<button type="button" class="sr-top ${kind}" data-item='${esc(JSON.stringify(it))}'>
    ${coverHTML(it.thumbnail, 'sr')}
    <div class="sr-meta">
      <div class="sr-kicker">Top result</div>
      <div class="sr-title">${esc(displayTitle(it.title) || it.title)}</div>
      <div class="sr-sub">${esc(it.subtitle || it.artist || '')}</div>
      <span class="pill-btn primary">${icon(ic)}<span>${cta}</span></span>
    </div>
  </button>`;
}
function searchResultsHTML(sections) {
  if (!sections || !sections.length) {
    return emptyHTML('No results', 'Try a different spelling or another artist, song, or playlist.', { ic: 'i-search' });
  }
  let html = '';
  const leftover = [];
  for (const sec of sections) {
    if (/^top result$/i.test(sec.title || '') && sec.items && sec.items[0]) {
      html += topResultHTML(sec.items[0]);
      continue;
    }
    leftover.push(...(sec.items || []));
  }
  if (sections.length === 1 && leftover.length && !/^top result$/i.test(sections[0].title || '')) {
    const allCard = leftover.every(isSearchCard);
    const allRow = leftover.every((i) => !isSearchCard(i));
    if (allCard || allRow) {
      html += allRow
        ? `<div class="shelf"><div class="shelf-title">${esc(sections[0].title || 'Songs')}</div><div class="track-list">${leftover.map((i) => trackRowHTML(i)).join('')}</div></div>`
        : `<div class="shelf"><div class="shelf-title">${esc(sections[0].title || 'Results')}</div>${carouselHTML(leftover.map(cardHTML).join(''))}</div>`;
      return html;
    }
  }
  const groups = { song: [], video: [], album: [], artist: [], playlist: [], browse: [] };
  leftover.forEach((it) => {
    let t = it.type || (it.videoId ? 'song' : 'browse');
    if (!groups[t]) t = it.videoId ? 'song' : 'browse';
    groups[t].push(it);
  });
  ['song', 'video', 'album', 'artist', 'playlist', 'browse'].forEach((t) => {
    const items = groups[t];
    if (!items.length) return;
    const title = SEARCH_TYPE_LABEL[t];
    html += (t === 'song' || t === 'video')
      ? `<div class="shelf"><div class="shelf-title">${title}</div><div class="track-list">${items.map((i) => trackRowHTML(i)).join('')}</div></div>`
      : `<div class="shelf"><div class="shelf-title">${title}</div>${carouselHTML(items.map(cardHTML).join(''))}</div>`;
  });
  return html || emptyHTML('No results', 'Try a different spelling or another artist, song, or playlist.', { ic: 'i-search' });
}
function relatedSectionsHTML(sections) {
  return (sections || []).map((sec) => {
    const items = sec.items || [];
    if (!items.length) return '';
    const allSongs = items.every((i) => i.videoId && !isSearchCard(i));
    if (allSongs) {
      return `<div class="shelf"><div class="shelf-title">${esc(sec.title || 'Songs')}</div>
        <div class="track-list">${items.slice(0, 16).map((i) => trackRowHTML(i)).join('')}</div></div>`;
    }
    return `<div class="shelf"><div class="shelf-title">${esc(sec.title || 'More')}</div>${carouselHTML(items.map(cardHTML).join(''))}</div>`;
  }).join('');
}
function recentSearchHTML() {
  const rec = store.get('srec', []).filter(Boolean).slice(0, 8);
  if (!rec.length) return '';
  return `<div class="shelf-title recent-head"><span>Recent searches</span>
    <button type="button" class="q-clear" id="srec-clear">Clear</button></div>
    <div class="recent-row">${rec.map((qq) => `<span class="recent-chip">
      <button type="button" class="recent-go" data-q="${esc(qq)}">${icon('i-clock')}<span>${esc(qq)}</span></button>
      <button type="button" class="recent-x" data-rm="${esc(qq)}" title="Remove">${icon('i-x')}</button>
    </span>`).join('')}</div>`;
}
function bindSearchChrome(view, q, filter) {
  const input = $('#search-input');
  const bar = $('.search-bar', view);
  const clearBtn = $('#search-clear');
  const syncClear = () => bar && bar.classList.toggle('has-q', !!(input && input.value.trim()));
  syncClear();
  if (clearBtn) clearBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (input) {
      input.value = '';
      syncClear();
      const sug = $('#suggest');
      if (sug) sug.innerHTML = '';
    }
    if (q) openSearchWithFocus();
    else if (input) {
      input.focus();
      if (window.BreAndroid && typeof window.BreAndroid.showKeyboard === 'function') {
        try { window.BreAndroid.showKeyboard(); } catch {}
      }
    }
  });
  if (bar && input) {
    bar.addEventListener('click', (e) => {
      if (e.target && e.target.closest('#search-clear')) return;
      input.focus();
      if (window.BreAndroid && typeof window.BreAndroid.showKeyboard === 'function') {
        try { window.BreAndroid.showKeyboard(); } catch {}
      }
    });
  }
  if (!q && input) {
    input.focus();
    try { input.setSelectionRange((input.value || '').length, (input.value || '').length); } catch {}
  }
  const submitSearch = () => {
    if (!input || !input.value.trim()) return;
    const term = input.value.trim();
    pushRecentSearch(term);
    input.blur();
    go(`#/search/${encodeURIComponent(term)}${filter && filter !== 'all' ? '?filter=' + filter : ''}`);
  };
  const form = $('#search-form');
  if (form) {
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      submitSearch();
    });
  }
  let sugT;
  if (input) {
    input.addEventListener('input', () => {
      syncClear();
      clearTimeout(sugT);
      const v = input.value.trim();
      if (!v) { $('#suggest').innerHTML = ''; return; }
      sugT = setTimeout(async () => {
        try {
          const d = await api(`/api/suggest?q=${encodeURIComponent(v)}`);
          $('#suggest').innerHTML = (d.suggestions || []).slice(0, 6).map((s) => `<button type="button">${icon('i-search')}<span>${esc(s)}</span></button>`).join('');
          $$('#suggest button').forEach((b) => b.addEventListener('click', () => {
            const term = b.querySelector('span') ? b.querySelector('span').textContent : b.textContent;
            pushRecentSearch(term);
            go(`#/search/${encodeURIComponent(term)}`);
          }));
        } catch {}
      }, 220);
    });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { $('#suggest').innerHTML = ''; input.blur(); return; }
      if ((e.key === 'Enter' || e.keyCode === 13) && input.value.trim()) {
        e.preventDefault();
        submitSearch();
      }
    });
  }
  $$('.search-chips .chip', view).forEach((c) => c.addEventListener('click', () => {
    const f = c.dataset.f;
    const term = (input && input.value.trim()) || q;
    if (!term) return;
    go(`#/search/${encodeURIComponent(term)}${f !== 'all' ? '?filter=' + f : ''}`);
  }));
  $$('.recent-go', view).forEach((b) => b.addEventListener('click', () => go(`#/search/${encodeURIComponent(b.dataset.q)}`)));
  $$('.recent-x', view).forEach((b) => b.addEventListener('click', (e) => {
    e.stopPropagation();
    removeRecentSearch(b.dataset.rm);
    const chip = b.closest('.recent-chip');
    if (chip) chip.remove();
    if (!$('.recent-chip', view)) {
      const head = $('.recent-head', view);
      const row = $('.recent-row', view);
      if (head) head.remove();
      if (row) row.remove();
    }
  }));
  const clr = $('#srec-clear');
  if (clr) clr.addEventListener('click', () => { store.set('srec', []); viewSearch(view, '', filter); });
}
async function viewSearch(view, q = '', filter = null) {
  const filters = ['all', 'songs', 'videos', 'albums', 'artists', 'playlists'];
  const hist = !q ? Library.history.slice(0, 6) : [];
  view.innerHTML = `
    ${q ? '' : `<div class="page-title">${esc(t('nav_search'))}</div>`}
    <form id="search-form" class="search-bar${q ? ' has-q' : ''}" action="javascript:void(0)">${icon('i-search', 'ic search-ic')}<input id="search-input" type="search" inputmode="search" enterkeyhint="search" placeholder="${esc(t('search_placeholder'))}" value="${esc(q)}" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false"><button type="button" class="search-clear" id="search-clear" title="Clear">${icon('i-x')}</button></form>
    <div class="suggest" id="suggest"></div>
    ${q ? `<div class="search-chips">${filters.map((f) => `<button type="button" class="chip ${((filter || 'all') === f) ? 'active' : ''}" data-f="${f}">${f[0].toUpperCase() + f.slice(1)}</button>`).join('')}</div>` : recentSearchHTML()}
    <div id="search-results">${q
      ? `<div class="loading-note">${esc(t('searching'))}</div>`
      : `${hist.length ? `<div class="shelf"><div class="shelf-title">${esc(t('recently_played'))}</div><div class="track-list">${hist.map((s) => trackRowHTML({ ...s, subtitle: s.artist })).join('')}</div></div>` : ''}<div id="browse-all"><div class="shelf-title">${esc(t('browse_all'))}</div><div class="mood-grid" id="browse-grid"><div class="loading-note">${esc(t('loading'))}</div></div></div>`}</div>`;
  bindSearchChrome(view, q, filter);
  if (!q) bindItems($('#search-results'));
  if (!q) {
    try {
      const d = await api('/api/moods');
      const grid = $('#browse-grid');
      if (grid) {
        grid.innerHTML = (d.categories || []).map(moodCardHTML).join('');
        bindMoods(grid);
      }
    } catch {
      const grid = $('#browse-grid');
      if (grid) grid.innerHTML = emptyHTML('Could not load moods', 'Check your connection and try again.', { label: 'Retry', go: '#/search', ic: 'i-search' });
    }
    return;
  }
  try {
    const d = await api(`/api/search?q=${encodeURIComponent(q)}${filter && filter !== 'all' ? '&filter=' + filter : ''}`);
    pushRecentSearch(q);
    $('#suggest').innerHTML = '';
    const res = $('#search-results');
    res.innerHTML = searchResultsHTML(d.sections || []);
    bindItems(res);
  } catch (e) {
    const res = $('#search-results');
    if (res) res.innerHTML = emptyHTML('Search failed', esc(e.message || 'Try again in a moment.'), { label: 'Retry', go: `#/search/${encodeURIComponent(q)}`, ic: 'i-search' });
  }
}

/* ---- Charts ---- */
async function viewCharts(view) {
  view.innerHTML = skeletonHTML;
  const d = await api('/api/charts');
  const dateLine = new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long' });
  const secs = d.sections || [];
  let body = '';
  secs.forEach((sec, i) => {
    const items = sec.items || [];
    if (i === 0 && items.length && items.length <= 6 && items.every(isSearchCard)) {
      body += `<div class="shelf"><div class="shelf-title">${esc(sec.title)}</div><div class="chart-grid">${items.map(cardHTML).join('')}</div></div>`;
    } else {
      body += shelfHTML(sec);
    }
  });
  view.innerHTML = `<div class="hello-row"><div><div class="greeting">${esc(dateLine)}</div><h1 class="page-title">Charts</h1></div></div>`
    + (body || emptyHTML('No charts right now', 'Try again in a moment.', { label: 'Retry', go: '#/charts', ic: 'i-chart' }));
  bindItems(view);
}

/* Spotify browse-tile palette (fallback when YT colors are missing) */
const MOOD_COLORS = ['#1db954','#e13300','#7358ff','#e8115b','#148a08','#dc148c','#bc5900','#8d67ab','#e91429','#1e3264','#537aa1','#af2896','#477d95','#ba5d07','#0d73ec','#8c1932'];

/* ---- Moods ---- */
async function viewMoods(view) {
  view.innerHTML = `<div class="page-title">Moods & genres</div><div class="loading-note">Loading…</div>`;
  const d = await api('/api/moods');
  view.innerHTML = `<div class="page-title">Moods & genres</div>
    <div class="mood-grid">${d.categories.map(moodCardHTML).join('')}</div>`;
  bindMoods(view);
}

/* ---- Stats (local scrobble) ---- */
function viewStats(view) {
  const st = Library.stats;
  const rows = Object.entries(st).map(([videoId, v]) => ({ videoId, ...v }));
  const totalPlays = rows.reduce((a, r) => a + r.plays, 0);
  const totalMin = Math.round(rows.reduce((a, r) => a + r.secs, 0) / 60);
  // top artists
  const byArtist = {};
  rows.forEach((r) => {
    const a = (r.artist || 'Unknown').split(',')[0].trim() || 'Unknown';
    byArtist[a] = (byArtist[a] || 0) + r.plays;
  });
  const topArtists = Object.entries(byArtist).sort((x, y) => y[1] - x[1]).slice(0, 10);
  const topSongs = [...rows].sort((x, y) => y.plays - x.plays).slice(0, 20);
  const maxA = topArtists[0] ? topArtists[0][1] : 1;
  view.innerHTML = `<div class="hello-row"><div>
      <div class="greeting">This device only</div>
      <h1 class="page-title">Listening stats</h1>
    </div>${rows.length ? `<button type="button" id="btn-wrapped" class="pill-btn primary">${icon('i-image')}<span>Bre Wrapped</span></button>` : ''}</div>
    <div class="stats-cards">
      <div class="stat-card"><div class="stat-num">${totalPlays}</div><div class="stat-lbl">Total plays</div></div>
      <div class="stat-card"><div class="stat-num">${totalMin}</div><div class="stat-lbl">Minutes listened</div></div>
      <div class="stat-card"><div class="stat-num">${rows.length}</div><div class="stat-lbl">Unique songs</div></div>
      <div class="stat-card"><div class="stat-num">${Object.keys(byArtist).length}</div><div class="stat-lbl">Artists</div></div>
    </div>
    ${topArtists.length ? `<div class="shelf"><div class="shelf-title">Top artists</div>
      ${topArtists.map(([a, n], i) => `<div class="stat-bar-row"><span class="sb-rank">${i + 1}</span><span class="sb-name">${esc(a)}</span><div class="sb-bar"><div style="width:${(n / maxA) * 100}%"></div></div><span class="sb-n">${n}</span></div>`).join('')}</div>` : ''}
    ${topSongs.length ? `<div class="shelf"><div class="shelf-title">Most played</div>${trackHeadHTML()}<div class="track-list">
      ${topSongs.map((r, i) => trackRowHTML({ videoId: r.videoId, title: r.title, subtitle: `${r.artist} · ${r.plays} plays · ${Math.round(r.secs / 60)} min`, thumbnail: r.thumbnail, tn: i + 1 })).join('')}</div></div>` : ''}
    ${!rows.length ? emptyHTML('No stats yet', 'Play some music — totals build up as you listen.', { label: 'Browse home', go: '#/home', ic: 'i-chart' }) : ''}`;
  bindItems(view);
  const wBtn = $('#btn-wrapped', view);
  if (wBtn) wBtn.addEventListener('click', () => openWrappedModal({ totalPlays, totalMin, uniqueCount: rows.length, topArtists, topSongs }));
}

/* ---- Library ---- */
async function viewLibrary(view, tab) {
  const tabs = [['playlists', 'Playlists'], ['favorites', 'Favorites'], ['saved', 'Saved'], ['history', 'History'], ['offline', 'Offline'], ['stats', 'Stats']];
  if (tab === 'stats') { go('#/stats'); return; }
  let body = '';
  let offlineTracks = [];
  if (tab === 'offline') {
    try { offlineTracks = await OfflineDB.list(); } catch { offlineTracks = []; }
    const rows = offlineTracks.map((tr, i) => `
      <div class="track" data-offidx="${i}">
        <div class="t-num">${i + 1}</div>
        ${tr.cover ? `<img class="t-art" src="${esc(tr.cover)}" alt="" />` : `<div class="art-ph art-ph-track">${icon('i-note')}</div>`}
        <div class="t-meta">
          <div class="tt">${esc(tr.title)}<span class="offline-badge">OFFLINE</span></div>
          <div class="ts">${esc(tr.artist || 'Audio lokal')}${tr.album ? ` · ${esc(tr.album)}` : ''}</div>
        </div>
        <div class="tdur">${tr.duration ? fmtTime(tr.duration) : ''}</div>
        <button type="button" class="tbtn btn-off-del" data-offid="${esc(tr.id)}" title="Hapus" style="display:inline-flex;opacity:1">${icon('i-trash')}</button>
      </div>`).join('');
    body = `<div class="lib-actions">
        <button class="pill-btn primary" id="btn-add-offline">${icon('i-plus')}<span>Import MP3 / Audio Lokal</span></button>
        ${offlineTracks.length ? `<button class="pill-btn" id="off-play">${icon('i-play')}<span>Play all</span></button><button class="pill-btn" id="off-shuffle">${icon('i-shuffle')}<span>Shuffle</span></button>` : ''}
      </div>` + (rows
        ? `<div class="track-list">${rows}</div>`
        : emptyHTML('Belum ada lagu offline', 'Import file MP3/M4A/WAV dari HP atau hasil download agar bisa diputar tanpa internet.', { ic: 'i-note' }));
  } else if (tab === 'favorites') {
    const f = Library.favorites;
    if (f.length) {
      const head = detailHeadHTML({
        kicker: 'Playlist',
        title: 'Liked Songs',
        subtitle: `${f.length} song${f.length === 1 ? '' : 's'}`,
        gradient: 'liked',
        actions:
          `<button class="pill-btn primary play-main" id="fav-play" title="Play all">${icon('i-play')}<span>Play all</span></button>` +
          `<button class="pill-btn" id="fav-shuffle">${icon('i-shuffle')}<span>Shuffle</span></button>`,
      });
      body = head + trackHeadHTML() + `<div class="track-list">${f.map((s, i) => trackRowHTML({ ...s, subtitle: s.artist, tn: i + 1 })).join('')}</div>`;
    } else {
      body = emptyHTML('No liked songs yet', 'Tap the heart on any song to save it here.', { label: 'Find songs', go: '#/search', ic: 'i-heart-o' });
    }
  } else if (tab === 'history') {
    const h = Library.history;
    body = h.length
      ? `${trackHeadHTML()}<div class="track-list">${h.map((s, i) => trackRowHTML({ ...s, subtitle: s.artist, tn: i + 1 })).join('')}</div>`
      : emptyHTML('Nothing played yet', 'Songs you play will show up here.', { label: 'Browse home', go: '#/home', ic: 'i-clock' });
  } else if (tab === 'saved') {
    const sv = Library.saved;
    body = sv.length
      ? `<div class="lib-grid">${sv.map(cardHTML).join('')}</div>`
      : emptyHTML('Nothing saved yet', 'Open any album, playlist or artist and tap Save.', { label: 'Browse moods', go: '#/moods', ic: 'i-save' });
  } else {
    const pls = Library.playlists;
    const hasApkUpdate = !!(window.BreAndroid && typeof window.BreAndroid.checkForUpdate === 'function');
    const apkVer = hasApkUpdate && typeof window.BreAndroid.getAppVersion === 'function' ? window.BreAndroid.getAppVersion() : '';
    body = `<div class="lib-actions">
        <button class="pill-btn primary" id="btn-newpl">${icon('i-plus')}<span>New playlist</span></button>
        <button class="pill-btn" id="btn-import">${icon('i-download')}<span>Import YT / Spotify</span></button>
        <button class="pill-btn" id="btn-backup">${icon('i-download')}<span>Backup</span></button>
        <button class="pill-btn" id="btn-restore">${icon('i-upload')}<span>Restore</span></button>
        ${hasApkUpdate ? `<button class="pill-btn" id="btn-check-update">${icon('i-repeat')}<span>Cek Update${apkVer ? ` (v${esc(apkVer)})` : ''}</span></button>` : ''}
      </div>`;
    const cards = (Library.favorites.length ? likedCardHTML() : '') + pls.map((p) => `<div class="card" data-pl="${p.id}"><div class="art">${coverHTML(p.cover || (p.tracks[0] && p.tracks[0].thumbnail))}<div class="play-ov">${icon('i-play')}</div></div><div class="t">${esc(p.name)}</div><div class="s">${p.tracks.length} songs</div></div>`).join('');
    body += cards
      ? `<div class="lib-grid">${cards}</div>`
      : emptyHTML('No playlists yet', 'Use New playlist above, or import one from YouTube Music.', { ic: 'i-note' });
  }
  view.innerHTML = `<div class="page-title">${esc(t('your_library'))}</div>
    <div class="chip-row">${tabs.map(([id, l]) => `<button class="chip ${tab === id ? 'active' : ''}" onclick="location.hash='#/library/${id}'">${l}</button>`).join('')}</div>${body}`;
  bindItems(view);
  const addOff = $('#btn-add-offline', view);
  if (addOff) addOff.addEventListener('click', pickOfflineAudioFiles);
  if (offlineTracks.length) {
    const toQueue = (list) => list.map((tr) => ({
      videoId: tr.id,
      _offlineId: tr.id,
      title: tr.title,
      artist: tr.artist || 'Audio lokal',
      thumbnail: tr.cover || '',
      duration: tr.duration ? fmtTime(tr.duration) : '',
    }));
    $$('[data-offidx]', view).forEach((el) => el.addEventListener('click', () => {
      const idx = Number(el.dataset.offidx);
      const q = toQueue(offlineTracks);
      playSong(q[idx], q, idx, 'Offline');
    }));
    const op = $('#off-play', view);
    if (op) op.addEventListener('click', () => { const q = toQueue(offlineTracks); playSong(q[0], q, 0, 'Offline'); });
    const osh = $('#off-shuffle', view);
    if (osh) osh.addEventListener('click', () => { const q = toQueue(offlineTracks).sort(() => Math.random() - 0.5); playSong(q[0], q, 0, 'Offline'); });
    $$('.btn-off-del', view).forEach((b) => b.addEventListener('click', async (e) => {
      e.stopPropagation();
      await OfflineDB.remove(b.dataset.offid);
      toast('Lagu offline dihapus');
      viewLibrary(view, 'offline');
    }));
  }
  const np = $('#btn-newpl');
  if (np) np.addEventListener('click', openCreatePlaylist);
  const im = $('#btn-import');
  if (im) im.addEventListener('click', openImportForm);
  const bk = $('#btn-backup');
  if (bk) bk.addEventListener('click', openBackupForm);
  const rs = $('#btn-restore');
  if (rs) rs.addEventListener('click', openRestoreForm);
  const cu = $('#btn-check-update');
  if (cu) cu.addEventListener('click', () => {
    try { window.BreAndroid && window.BreAndroid.checkForUpdate(); } catch {}
  });
  const fp = $('#fav-play');
  if (fp) fp.addEventListener('click', () => { const q = [...Library.favorites]; playSong(q[0], q, 0, 'Liked Songs'); });
  const fsh = $('#fav-shuffle');
  if (fsh) fsh.addEventListener('click', () => { const q = [...Library.favorites].sort(() => Math.random() - 0.5); playSong(q[0], q, 0, 'Liked Songs'); });
  $$('[data-pl]', view).forEach((el) => el.addEventListener('click', () => go(`#/localpl/${el.dataset.pl}`)));
  $$('[data-nav]', view).forEach((el) => el.addEventListener('click', () => go(el.dataset.nav)));
}

function pickOfflineAudioFiles() {
  const inp = document.createElement('input');
  inp.type = 'file';
  inp.accept = 'audio/*,.mp3,.m4a,.wav,.ogg,.flac';
  inp.multiple = true;
  inp.onchange = async () => {
    const files = [...(inp.files || [])];
    if (!files.length) return;
    let added = 0;
    for (const f of files) {
      try {
        const base = f.name.replace(/\.[^.]+$/, '').trim() || 'Audio';
        const parts = base.split(/\s*[-–—]\s*/);
        let artist = parts.length > 1 ? parts[0].trim() : 'Audio lokal';
        let title = parts.length > 1 ? parts.slice(1).join(' - ').trim() : base;
        let album = '';
        let cover = '';
        try {
          const headBuf = await f.slice(0, Math.min(f.size, 512 * 1024)).arrayBuffer();
          const tag = await parseID3Metadata(headBuf);
          if (tag.title) title = tag.title;
          if (tag.artist) artist = tag.artist;
          if (tag.album) album = tag.album;
          if (tag.cover) cover = tag.cover;
        } catch {}
        const duration = await new Promise((res) => {
          const tmp = document.createElement('audio');
          const u = URL.createObjectURL(f);
          tmp.preload = 'metadata';
          tmp.onloadedmetadata = () => { const d = tmp.duration; URL.revokeObjectURL(u); res(Number.isFinite(d) ? d : 0); };
          tmp.onerror = () => { URL.revokeObjectURL(u); res(0); };
          tmp.src = u;
        });
        await OfflineDB.put({
          id: 'off_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
          title,
          artist,
          album,
          cover,
          duration,
          size: f.size,
          type: f.type || 'audio/mpeg',
          blob: f,
          addedAt: Date.now(),
        });
        added++;
      } catch {}
    }
    if (added) {
      toast(`${added} lagu offline ditambahkan`);
      viewLibrary($('#view'), 'offline');
    } else {
      toast('Gagal mengimpor file audio');
    }
  };
  inp.click();
}

/* ---- import a public YT Music playlist/album into local library ---- */
function openImportForm() {
  const modal = $('#modal');
  const body = $('#modal-body');
  const actions = $('.modal-actions');
  $('#modal-title').textContent = 'Import YouTube Music / Spotify';
  if (actions) actions.classList.add('hidden');
  body.innerHTML = `<form class="pl-form" id="im-form" autocomplete="off">
      <div class="pl-form-cover im" aria-hidden="true">${icon('i-download')}</div>
      <label class="pl-form-label" for="im-form-url">Link</label>
      <input id="im-form-url" class="pl-form-input" type="text" inputmode="url" placeholder="https://open.spotify.com/playlist/… atau music.youtube.com/…" />
      <div class="pl-form-hint">Tempel link publik playlist, album, artis, atau lagu dari <b>YouTube Music</b> maupun <b>Spotify</b>.</div>
      <div class="pl-form-actions">
        <button type="button" class="pill-btn" id="im-form-cancel">Cancel</button>
        <button type="submit" class="pill-btn primary" id="im-form-go">${icon('i-download')}<span>Import</span></button>
      </div>
    </form>`;
  const input = $('#im-form-url');
  const goBtn = $('#im-form-go');
  const submit = async () => {
    const url = (input && input.value || '').trim();
    if (!url) {
      if (input) { input.focus(); input.classList.add('shake'); setTimeout(() => input.classList.remove('shake'), 400); }
      return;
    }
    if (goBtn) { goBtn.disabled = true; goBtn.innerHTML = icon('i-download') + '<span>Importing…</span>'; }
    try {
      await importFromLink(url);
      closeModal();
    } catch (e) {
      toast('Import failed: ' + (e.message || 'try again'));
      if (goBtn) { goBtn.disabled = false; goBtn.innerHTML = icon('i-download') + '<span>Import</span>'; }
    }
  };
  $('#im-form').addEventListener('submit', (e) => { e.preventDefault(); submit(); });
  $('#im-form-cancel').addEventListener('click', closeModal);
  modal.classList.remove('hidden');
  setTimeout(() => input && input.focus(), 50);
}
async function importFromLink(url) {
  if (!url) return;
  toast('Resolving link…');
  const r = await api(`/api/resolve?url=${encodeURIComponent(url)}`);
  if (r.kind === 'spotify') {
    toast('Mencocokkan lagu Spotify ke katalog…');
    const sp = await api(`/api/spotify-import?type=${encodeURIComponent(r.type)}&id=${encodeURIComponent(r.id)}`);
    if (!sp.tracks || !sp.tracks.length) { toast('Tidak ada lagu yang cocok dari link Spotify tersebut'); return; }
    if (r.type === 'track') {
      openSongNowPlaying(songFromItem(sp.tracks[0]));
      return;
    }
    const name = sp.name || 'Spotify Import';
    const pl = Library.createPlaylist(name);
    if (sp.cover) {
      const pls = Library.playlists;
      const found = pls.find((p) => p.id === pl.id);
      if (found) { found.cover = sp.cover; store.set('pls', pls); }
    }
    sp.tracks.forEach((tr) => Library.addToPlaylist(pl.id, songFromItem(tr)));
    toast(`Berhasil import "${name}" (${sp.tracks.length}/${sp.total} lagu)`);
    go(`#/localpl/${pl.id}`);
    return;
  }
  if (r.kind === 'song') {
    let song = { videoId: r.videoId, title: 'Loading…', playlistId: r.playlistId };
    try {
      const n = await api(`/api/next?videoId=${encodeURIComponent(r.videoId)}`);
      const hit = (n.queue || []).find((q) => q.videoId === r.videoId) || (n.queue || [])[0];
      if (hit) song = songFromItem(hit);
    } catch {}
    openSongNowPlaying(song);
    return;
  }
  if (r.kind === 'artist') { go(`#/artist/${r.id}`); return; }
  const d = await api(`/api/browse?id=${encodeURIComponent(r.id)}`);
  if (!d.tracks.length) { toast('No tracks found (playlist may be private)'); return; }
  const name = (d.header && d.header.title) || 'Imported playlist';
  const pl = Library.createPlaylist(name);
  d.tracks.forEach((t) => Library.addToPlaylist(pl.id, songFromItem(t)));
  toast(`Imported "${name}" (${d.tracks.length} songs)`);
  if ((location.hash || '').startsWith('#/library')) route();
  else go('#/library');
}

/* ---- backup / restore whole local library as a JSON file ---- */
function backupLibrary() {
  const data = {
    app: 'bre-music',
    version: 2,
    exportedAt: new Date().toISOString(),
    favorites: Library.favorites,
    playlists: Library.playlists,
    history: Library.history,
    saved: Library.saved,
    stats: Library.stats,
    settings: {
      theme: store.get('theme', 'dark'),
      vol: store.get('vol', 100),
      sb_on: store.get('sb_on', true),
      yt_hq: store.get('yt_hq', false),
      lang: currentLang(),
      lyrics_tl: Player.lyricsLang || '',
      eq_preset: store.get('eq_preset', 'flat'),
      eq_bass: Number(store.get('eq_bass', 0)) || 0,
      crossfade: Number(store.get('crossfade', 0)) || 0,
      viz: store.get('viz', true) !== false,
    },
  };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `bre-music-backup-${new Date().toISOString().slice(0, 10)}.json`;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  toast('Backup downloaded');
}
function restoreLibrary() {
  const inp = document.createElement('input');
  inp.type = 'file';
  inp.accept = 'application/json,.json';
  inp.onchange = () => {
    const f = inp.files[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const d = JSON.parse(reader.result);
        if (!d || (d.app !== 'bre-music' && d.app !== 'rich-music' && d.app !== 'smw')) throw new Error('Not a Bre Music backup');
        const hasLib = Array.isArray(d.favorites) || Array.isArray(d.playlists) || Array.isArray(d.saved) || Array.isArray(d.history);
        if (!hasLib) throw new Error('Backup file is empty or invalid');
        if (Array.isArray(d.favorites)) store.set('fav', d.favorites);
        if (Array.isArray(d.playlists)) store.set('pls', d.playlists);
        if (Array.isArray(d.history)) store.set('hist', d.history);
        if (Array.isArray(d.saved)) store.set('sav', d.saved);
        if (d.stats && typeof d.stats === 'object' && !Array.isArray(d.stats)) store.set('stats', d.stats);
        if (d.settings && typeof d.settings === 'object') {
          if (d.settings.theme === 'light' || d.settings.theme === 'dark') {
            store.set('theme', d.settings.theme);
            document.documentElement.setAttribute('data-theme', d.settings.theme);
            updateThemeIcon();
          }
          if (typeof d.settings.vol === 'number') {
            store.set('vol', d.settings.vol);
            if (d.settings.vol > 0) { Player.muted = false; store.set('muted', false); }
            applyVolumeUI();
          }
          if (typeof d.settings.sb_on === 'boolean') {
            store.set('sb_on', d.settings.sb_on);
            Player.sbEnabled = d.settings.sb_on;
            $('#np-sb').classList.toggle('on', Player.sbEnabled);
          }
          if (typeof d.settings.yt_hq === 'boolean') {
            store.set('yt_hq', d.settings.yt_hq);
            Player.hq = d.settings.yt_hq;
            updateQualityButton();
          }
          if (typeof d.settings.lang === 'string' && d.settings.lang) {
            setAppLanguage(d.settings.lang, { silent: true });
          }
          if (typeof d.settings.lyrics_tl === 'string') {
            Player.lyricsLang = d.settings.lyrics_tl;
            store.set('lyrics_tl', Player.lyricsLang);
            updateLyricsTransButton();
          }
          if (typeof d.settings.eq_preset === 'string') { store.set('eq_preset', d.settings.eq_preset); }
          if (typeof d.settings.eq_bass === 'number') { store.set('eq_bass', d.settings.eq_bass); }
          applyEqualizer();
          if (typeof d.settings.crossfade === 'number') { store.set('crossfade', d.settings.crossfade); }
          if (typeof d.settings.viz === 'boolean') { store.set('viz', d.settings.viz); syncVisualizerState(); }
        }
        renderSidebarLibrary();
        toast('Library restored');
        closeModal();
        route();
      } catch (e) { toast('Restore failed: ' + e.message); }
    };
    reader.onerror = () => toast('Restore failed: could not read file');
    reader.readAsText(f);
  };
  inp.click();
}
function viewLocalPlaylist(view, pid) {
  const pl = Library.playlists.find((p) => p.id === pid);
  if (!pl) {
    view.innerHTML = emptyHTML('Playlist not found', 'It may have been deleted.', { label: 'Your Library', go: '#/library', ic: 'i-library' });
    bindEmptyCtas(view);
    return;
  }
  const rows = pl.tracks.map((s, i) => {
    const up = i === 0 ? ' disabled' : '';
    const dn = i === pl.tracks.length - 1 ? ' disabled' : '';
    return trackRowHTML({ ...s, subtitle: s.artist, plId: pid, plIndex: i, tn: i + 1 }, false,
      `<button class="tbtn btn-qup" data-i="${i}" title="Move up"${up}>${icon('i-chev-up')}</button>` +
      `<button class="tbtn btn-qdn" data-i="${i}" title="Move down"${dn}>${icon('i-chev-down')}</button>` +
      `<button class="tbtn btn-rm" data-vid="${esc(s.videoId)}" title="Remove">${icon('i-x')}</button>`);
  }).join('');
  const head = detailHeadHTML({
    kicker: 'Playlist',
    title: pl.name,
    subtitle: `${pl.tracks.length} song${pl.tracks.length === 1 ? '' : 's'} · Local playlist`,
    cover: pl.cover || (pl.tracks[0] && pl.tracks[0].thumbnail),
    gradient: 'playlist',
    actions:
      `<button class="pill-btn primary play-main" id="pl-play" title="Play">${icon('i-play')}<span>Play</span></button>` +
      `<button class="pill-btn" id="pl-shuffle">${icon('i-shuffle')}<span>Shuffle</span></button>` +
      `<button class="pill-btn" id="pl-cover">${icon('i-image')}<span>Cover</span></button>` +
      `<button class="pill-btn" id="pl-share">${icon('i-share')}<span>Share</span></button>` +
      `<button class="pill-btn" id="pl-rename">${icon('i-note')}<span>Rename</span></button>` +
      `<button class="pill-btn" id="pl-del">${icon('i-trash')}<span>Delete</span></button>`,
  });
  view.innerHTML = head +
    (rows ? trackHeadHTML() + `<div class="track-list">${rows}</div>` : emptyHTML('This playlist is empty', 'Open any song and tap Playlist to add it here.', { label: 'Find songs', go: '#/search', ic: 'i-note' }));
  bindItems(view);
  $$('.btn-rm', view).forEach((b) => b.addEventListener('click', (e) => {
    e.stopPropagation();
    Library.removeFromPlaylist(pid, b.dataset.vid);
    route();
  }));
  $$('.btn-qup', view).forEach((b) => b.addEventListener('click', (e) => {
    e.stopPropagation();
    if (Library.moveInPlaylist(pid, Number(b.dataset.i), -1)) route();
  }));
  $$('.btn-qdn', view).forEach((b) => b.addEventListener('click', (e) => {
    e.stopPropagation();
    if (Library.moveInPlaylist(pid, Number(b.dataset.i), 1)) route();
  }));
  if (window.matchMedia('(min-width: 861px)').matches) {
    $$('.track', view).forEach((row) => {
      row.draggable = true;
      row.addEventListener('dragstart', (e) => {
        e.dataTransfer.setData('text/plain', row.dataset.pi);
        e.dataTransfer.effectAllowed = 'move';
        row.classList.add('dragging');
      });
      row.addEventListener('dragend', () => row.classList.remove('dragging'));
      row.addEventListener('dragover', (e) => { e.preventDefault(); row.classList.add('drag-over'); });
      row.addEventListener('dragleave', () => row.classList.remove('drag-over'));
      row.addEventListener('drop', (e) => {
        e.preventDefault();
        row.classList.remove('drag-over');
        const from = Number(e.dataTransfer.getData('text/plain'));
        const to = Number(row.dataset.pi);
        if (!Number.isFinite(from) || !Number.isFinite(to) || from === to) return;
        const pls = Library.playlists;
        const cur = pls.find((p) => p.id === pid);
        if (!cur) return;
        const [item] = cur.tracks.splice(from, 1);
        cur.tracks.splice(to, 0, item);
        store.set('pls', pls);
        route();
      });
    });
  }
  $('#pl-play').addEventListener('click', () => pl.tracks.length && playSong(pl.tracks[0], [...pl.tracks], 0, pl.name));
  $('#pl-shuffle').addEventListener('click', () => {
    if (!pl.tracks.length) return;
    const q = [...pl.tracks].sort(() => Math.random() - 0.5);
    playSong(q[0], q, 0, pl.name);
  });
  const plCov = $('#pl-cover');
  if (plCov) plCov.addEventListener('click', () => pickPlaylistCover(pid));
  const plShr = $('#pl-share');
  if (plShr) plShr.addEventListener('click', () => shareLocalPlaylist(pl));
  $('#pl-rename').addEventListener('click', () => openRenamePlaylist(pid));
  $('#pl-del').addEventListener('click', () => openDeletePlaylist(pid));
}

/* ---- Browse (album / playlist / artist / mood) ---- */
async function viewBrowse(view, id, kind, extraParams) {
  view.innerHTML = skeletonHTML;
  const d = await api(`/api/browse?id=${encodeURIComponent(id)}${extraParams ? '&params=' + encodeURIComponent(extraParams) : ''}`);
  applyTint(id || kind);
  const h = d.header || { title: '', subtitle: '' };
  const kick = kind === 'artist' ? 'Artist' : kind === 'album' ? 'Album' : kind === 'playlist' ? 'Playlist' : 'Collection';
  let html = '';
  if (h.title) {
    html += `<div class="detail-head ${kind === 'artist' ? 'artist' : ''}">
      ${safeCover(h.thumbnail) ? `<img src="${esc(h.thumbnail)}" alt="">` : `<div class="detail-ph">${icon('i-note')}</div>`}
      <div class="detail-info"><div class="detail-kicker">${kick}</div><h1>${esc(h.title)}</h1>
        <div class="sub">${esc([h.strapline, h.subtitle].filter(Boolean).join(' • '))}${h.description ? `<br><span style="font-size:12.5px">${esc(h.description.slice(0, 260))}${h.description.length > 260 ? '…' : ''}</span>` : ''}</div>
        <div class="detail-actions">
          ${d.tracks.length ? `<button class="pill-btn primary play-main" id="br-play" title="Play">${icon('i-play')}<span>Play</span></button><button class="pill-btn" id="br-shuffle">${icon('i-shuffle')}<span>Shuffle</span></button>` : ''}
          <button class="pill-btn" id="br-save">${icon(Library.isSaved(id) ? 'i-save-f' : 'i-save')}<span>${Library.isSaved(id) ? 'Saved' : 'Save'}</span></button>
        </div>
      </div></div>`;
  }
  if (d.tracks.length) {
    const headerArtist = (h.artists && h.artists[0] && h.artists[0].name) || h.strapline || '';
    const headerArtistId = (h.artists && h.artists[0] && h.artists[0].browseId) || '';
    html += `${trackHeadHTML()}<div class="track-list">${d.tracks.map((t, i) => {
      const fromArr = (t.artists || []).map((a) => a.name).filter(Boolean).join(', ');
      const artist = t.artist || fromArr || headerArtist;
      return trackRowHTML({
        ...t,
        tn: i + 1,
        artist,
        subtitle: artist || t.subtitle,
        artistBrowseId: t.artistBrowseId || (t.artists && t.artists[0] && t.artists[0].browseId) || headerArtistId,
        duration: normalizeDuration(t.duration),
      });
    }).join('')}</div>`;
  }
  html += (d.sections || []).map(shelfHTML).join('');
  view.innerHTML = html || emptyHTML('Nothing here', 'This page has no songs or related albums yet.', { label: 'Go home', go: '#/home', ic: 'i-note' });
  bindItems(view);
  const toSongs = () => d.tracks.map((t) => ({ ...songFromItem(t), thumbnail: t.thumbnail || h.thumbnail }));
  const bp = $('#br-play');
  if (bp) bp.addEventListener('click', () => { const q = toSongs(); playSong(q[0], q, 0, h.title || ''); });
  const bs = $('#br-shuffle');
  if (bs) bs.addEventListener('click', () => { const q = toSongs().sort(() => Math.random() - 0.5); playSong(q[0], q, 0, h.title || ''); });
  const bsv = $('#br-save');
  if (bsv) bsv.addEventListener('click', () => {
    Library.toggleSaved({
      type: kind === 'artist' ? 'artist' : kind === 'album' ? 'album' : 'playlist',
      browseType: kind, browseId: id,
      title: h.title, subtitle: h.subtitle || '', thumbnail: h.thumbnail,
    });
    bsv.innerHTML = icon(Library.isSaved(id) ? 'i-save-f' : 'i-save') + `<span>${Library.isSaved(id) ? 'Saved' : 'Save'}</span>`;
  });
  // playing track highlight handled implicitly on rerender
}

/* ================= song overflow menu ================= */
function openSongMenu(song, opts = {}) {
  if (!song || !song.videoId) return;
  const modal = $('#modal');
  const body = $('#modal-body');
  const actions = $('.modal-actions');
  if (actions) actions.classList.remove('hidden');
  $('#modal-title').textContent = displayTitle(song.title) || 'Song';
  const liked = Library.isFav(song.videoId);
  const qi = opts.qi;
  const inUserQ = Number.isFinite(qi) && qi > Player.index && Player.queue[qi] && Player.queue[qi]._user;
  const isFirst = inUserQ && (qi === Player.index + 1 || !(Player.queue[qi - 1] && Player.queue[qi - 1]._user));
  const isLast = inUserQ && !(Player.queue[qi + 1] && Player.queue[qi + 1]._user);
  const inPl = !!(opts.plId && Number.isFinite(opts.plIndex));
  const pl = inPl ? Library.playlists.find((p) => p.id === opts.plId) : null;
  const isPlFirst = inPl && opts.plIndex === 0;
  const isPlLast = inPl && pl && opts.plIndex === pl.tracks.length - 1;
  const row = (act, ic, label, disabled) =>
    `<button type="button" class="modal-row${disabled ? ' disabled' : ''}" data-act="${act}"${disabled ? ' disabled' : ''}>${icon(ic)}<span>${label}</span></button>`;
  body.innerHTML = `<div class="sm-head">
      ${coverHTML(song.thumbnail, 'sm')}
      <div class="sm-meta"><div class="sm-t">${esc(displayTitle(song.title))}</div><div class="sm-s">${esc(song.artist || song.subtitle || '')}</div></div>
    </div>
    ${row('next', 'i-next', 'Play next')}
    ${row('queue', 'i-queue', 'Add to queue')}
    ${row('fav', liked ? 'i-heart-f' : 'i-heart-o', liked ? 'Favorited' : 'Favorite')}
    ${row('pl', 'i-plus', 'Add to playlist')}
    ${row('dl', 'i-download', 'Download')}
    ${row('share', 'i-share', 'Share')}
    ${row('artist', 'i-search', 'Go to artist')}
    ${inUserQ ? `${row('up', 'i-chev-up', 'Move up', isFirst)}${row('dn', 'i-chev-down', 'Move down', isLast)}${row('rm', 'i-x', 'Remove from queue')}` : ''}
    ${inPl ? `${row('plup', 'i-chev-up', 'Move up', isPlFirst)}${row('pldn', 'i-chev-down', 'Move down', isPlLast)}${row('plrm', 'i-x', 'Remove from playlist')}` : ''}`;
  $$('[data-act]', body).forEach((b) => b.addEventListener('click', () => {
    if (b.disabled) return;
    const a = b.dataset.act;
    if (a === 'next') queueSong(song, true);
    else if (a === 'queue') queueSong(song, false);
    else if (a === 'fav') Library.toggleFav(song);
    else if (a === 'pl') { openAddToPlaylist(song); return; }
    else if (a === 'dl') downloadSong(song);
    else if (a === 'share') { shareSong(song); }
    else if (a === 'artist') { goToArtist(song); }
    else if (a === 'up') moveQueued(qi, -1);
    else if (a === 'dn') moveQueued(qi, 1);
    else if (a === 'rm') removeQueued(qi);
    else if (a === 'plup') { if (Library.moveInPlaylist(opts.plId, opts.plIndex, -1)) route(); }
    else if (a === 'pldn') { if (Library.moveInPlaylist(opts.plId, opts.plIndex, 1)) route(); }
    else if (a === 'plrm') { Library.removeFromPlaylist(opts.plId, song.videoId); route(); }
    closeModal();
  }));
  modal.classList.remove('hidden');
}

function openNowPlayingMore() {
  const song = focusedSong();
  if (!song) return;
  const modal = $('#modal');
  const body = $('#modal-body');
  const actions = $('.modal-actions');
  if (actions) actions.classList.remove('hidden');
  $('#modal-title').textContent = displayTitle(song.title) || 'More';
  const row = (act, ic, label, on) =>
    `<button type="button" class="modal-row${on ? ' on' : ''}" data-npact="${act}">${icon(ic)}<span>${label}</span></button>`;
  const cf = Number(store.get('crossfade', 0)) || 0;
  const vizOn = store.get('viz', true) !== false;
  const abActive = !!(Player.abLoop && (Player.abLoop.a !== null || Player.abLoop.b !== null));
  const abLabel = Player.abLoop && Player.abLoop.a !== null
    ? (Player.abLoop.b !== null ? `A–B Loop · ${fmtTime(Player.abLoop.a)}–${fmtTime(Player.abLoop.b)}` : `A–B Loop · A=${fmtTime(Player.abLoop.a)} (Set B)`)
    : 'A–B Loop';
  body.innerHTML = `
    ${row('dl', 'i-download', t('download'))}
    ${row('share', 'i-share', t('share'))}
    ${row('eq', 'i-eq', `Equalizer · ${(store.get('eq_preset', 'flat') || 'flat').toUpperCase()}`, (store.get('eq_preset', 'flat') !== 'flat') || (Number(store.get('eq_bass', 0)) > 0))}
    ${row('cf', 'i-repeat', cf ? `Crossfade · ${cf}s` : 'Crossfade · Off', cf > 0)}
    ${row('ab', 'i-repeat-1', abLabel, abActive)}
    ${row('drive', 'i-car', 'Driving Mode')}
    ${row('viz', 'i-chart', vizOn ? 'Visualizer on' : 'Visualizer off', vizOn)}
    ${row('artist', 'i-search', 'Go to artist')}
    ${row('autoplay', 'i-radio', Player.autoplay ? 'Autoplay on' : 'Autoplay off', Player.autoplay)}
    ${row('speed', 'i-clock', `Speed · ${Player.speed}×`)}
    ${row('float', 'i-pip', Player.floatOn ? 'Widget on' : 'Widget')}
    ${row('quality', 'i-expand', Player.hq ? 'Quality · Max' : 'Quality · YouTube Music')}
    ${row('sb', 'i-next', Player.sbEnabled ? 'SponsorBlock on' : 'SponsorBlock')}
    ${(window.BreAndroid && typeof window.BreAndroid.checkForUpdate === 'function') ? row('update', 'i-repeat', `Cek Update APK (v${window.BreAndroid.getAppVersion ? window.BreAndroid.getAppVersion() : ''})`) : ''}`;
  $$('[data-npact]', body).forEach((b) => b.addEventListener('click', () => {
    const a = b.dataset.npact;
    if (a === 'eq') { openEqualizerModal(); return; }
    if (a === 'ab') { openAbLoopModal(); return; }
    if (a === 'update') { closeModal(); try { window.BreAndroid.checkForUpdate(); } catch {} return; }
    if (a === 'dl') downloadSong(song);
    else if (a === 'share') shareSong(song);
    else if (a === 'cf') cycleCrossfade();
    else if (a === 'drive') openDrivingMode();
    else if (a === 'viz') toggleVisualizer();
    else if (a === 'artist') goToArtist(song);
    else if (a === 'autoplay') toggleAutoplay();
    else if (a === 'speed') cycleSpeed();
    else if (a === 'float') toggleFloatWidget();
    else if (a === 'quality') toggleQuality();
    else if (a === 'sb') toggleSB();
    closeModal();
  }));
  modal.classList.remove('hidden');
}
function syncNpMore() {
  const btn = $('#np-more');
  const eqOn = (store.get('eq_preset', 'flat') !== 'flat') || (Number(store.get('eq_bass', 0)) > 0);
  const cfOn = (Number(store.get('crossfade', 0)) || 0) > 0;
  const abOn = !!(Player.abLoop && Player.abLoop.a !== null && Player.abLoop.b !== null);
  if (btn) btn.classList.toggle('has-on', !!(Player.floatOn || Player.sbEnabled || Player.hq || !Player.autoplay || eqOn || cfOn || abOn));
}
function closeModal() {
  const modal = $('#modal');
  if (modal) modal.classList.add('hidden');
  const actions = $('.modal-actions');
  if (actions) actions.classList.remove('hidden');
}
function songArtistBrowseId(s) {
  if (!s) return '';
  if (s.artistBrowseId) return s.artistBrowseId;
  const a = s.artists && s.artists[0];
  return (a && a.browseId) || '';
}
function goToArtist(song) {
  const s = song || focusedSong();
  if (!s) return;
  const id = songArtistBrowseId(s);
  closeNowPlaying();
  if (id) go(`#/artist/${id}`);
  else if (s.artist) go(`#/search/${encodeURIComponent(String(s.artist).split(',')[0].trim())}`);
}
async function openSharedSong(videoId) {
  if (!videoId) return;
  let song = { videoId, title: 'Song' };
  try {
    const d = await api(`/api/next?videoId=${encodeURIComponent(videoId)}`);
    const hit = (d.queue || []).find((q) => q.videoId === videoId) || (d.queue || [])[0];
    if (hit) song = songFromItem(hit);
  } catch {}
  openSongNowPlaying(song);
}
async function shareSong(song) {
  const s = song || focusedSong();
  if (!s || !s.videoId) return;
  if (isOfflineSong(s)) { toast('Lagu offline tidak memiliki tautan online'); return; }
  const url = `${location.origin}${location.pathname}#/song/${s.videoId}`;
  const title = displayTitle(s.title) || s.title || 'Song';
  const text = s.artist ? `${title} — ${s.artist}` : title;
  if (navigator.share) {
    try {
      await navigator.share({ title, text, url });
      return;
    } catch (e) {
      if (e && e.name === 'AbortError') return;
    }
  }
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) await navigator.clipboard.writeText(url);
    else {
      const ta = document.createElement('textarea');
      ta.value = url; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove();
    }
    toast('Link copied');
  } catch {
    toast(url);
  }
}
function openSleepTimer() {
  const modal = $('#modal');
  const body = $('#modal-body');
  const actions = $('.modal-actions');
  $('#modal-title').textContent = 'Sleep timer';
  if (actions) actions.classList.add('hidden');
  const active = !!Player.sleepTimer;
  body.innerHTML = `<form class="pl-form" id="sl-form">
      <div class="pl-form-cover" aria-hidden="true">${icon('i-clock')}</div>
      <div class="pl-form-hint">${active ? 'A timer is already running. Pick a new time to replace it.' : 'Pause playback after the selected time.'}</div>
      <div class="pl-presets" id="sl-presets">
        ${[15, 30, 45, 60].map((m) => `<button type="button" class="chip" data-m="${m}">${m} min</button>`).join('')}
      </div>
      <label class="pl-form-label" for="sl-mins">Custom (minutes)</label>
      <input id="sl-mins" class="pl-form-input" type="number" min="0" max="240" placeholder="e.g. 20" />
      <div class="pl-form-actions">
        <button type="button" class="pill-btn" id="sl-cancel-timer">${active ? 'Cancel timer' : 'Close'}</button>
        <button type="submit" class="pill-btn primary">Start</button>
      </div>
    </form>`;
  const input = $('#sl-mins');
  const start = (m) => {
    clearTimeout(Player.sleepTimer);
    Player.sleepTimer = null;
    $('#np-sleep') && $('#np-sleep').classList.remove('on');
    if (m > 0) {
      Player.sleepTimer = setTimeout(() => {
        userPause();
        Player.sleepTimer = null;
        $('#np-sleep') && $('#np-sleep').classList.remove('on');
        toast('Sleep timer: paused');
      }, m * 60000);
      $('#np-sleep') && $('#np-sleep').classList.add('on');
      toast(`Sleeping in ${m} min`);
    } else toast('Sleep timer cancelled');
    closeModal();
  };
  $$('#sl-presets .chip').forEach((c) => c.addEventListener('click', () => start(Number(c.dataset.m))));
  $('#sl-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const m = Number(input.value);
    if (!Number.isFinite(m) || m < 0) { input.classList.add('shake'); setTimeout(() => input.classList.remove('shake'), 400); return; }
    start(m);
  });
  $('#sl-cancel-timer').addEventListener('click', () => {
    if (Player.sleepTimer) start(0);
    else closeModal();
  });
  modal.classList.remove('hidden');
  setTimeout(() => input && input.focus(), 50);
}
function openBackupForm() {
  const modal = $('#modal');
  const body = $('#modal-body');
  const actions = $('.modal-actions');
  $('#modal-title').textContent = 'Backup library';
  if (actions) actions.classList.add('hidden');
  body.innerHTML = `<div class="pl-form">
      <div class="pl-form-cover" aria-hidden="true">${icon('i-download')}</div>
      <div class="pl-form-hint">Download a JSON file of your playlists, favorites, history, and settings. Keep it somewhere safe.</div>
      <div class="pl-form-actions">
        <button type="button" class="pill-btn" id="bk-close">Cancel</button>
        <button type="button" class="pill-btn primary" id="bk-go">${icon('i-download')}<span>Download backup</span></button>
      </div>
    </div>`;
  $('#bk-close').addEventListener('click', closeModal);
  $('#bk-go').addEventListener('click', () => { backupLibrary(); closeModal(); });
  modal.classList.remove('hidden');
}
function openRestoreForm() {
  const modal = $('#modal');
  const body = $('#modal-body');
  const actions = $('.modal-actions');
  $('#modal-title').textContent = 'Restore library';
  if (actions) actions.classList.add('hidden');
  body.innerHTML = `<div class="pl-form">
      <div class="pl-form-cover im" aria-hidden="true">${icon('i-upload')}</div>
      <div class="pl-form-hint">This replaces your current library with the backup file. Playlists and favorites on this device will be overwritten.</div>
      <div class="pl-form-actions">
        <button type="button" class="pill-btn" id="rs-close">Cancel</button>
        <button type="button" class="pill-btn primary" id="rs-go">${icon('i-upload')}<span>Choose file</span></button>
      </div>
    </div>`;
  $('#rs-close').addEventListener('click', closeModal);
  $('#rs-go').addEventListener('click', () => restoreLibrary());
  modal.classList.remove('hidden');
}
function openCreatePlaylist() {
  const modal = $('#modal');
  const body = $('#modal-body');
  const actions = $('.modal-actions');
  $('#modal-title').textContent = 'Create playlist';
  if (actions) actions.classList.add('hidden');
  body.innerHTML = `<form class="pl-form" id="pl-form" autocomplete="off">
      <div class="pl-form-cover" aria-hidden="true">${icon('i-note')}</div>
      <label class="pl-form-label" for="pl-form-name">Playlist name</label>
      <input id="pl-form-name" class="pl-form-input" type="text" maxlength="80" placeholder="My playlist" />
      <div class="pl-form-hint">Give it a name — you can add songs anytime.</div>
      <div class="pl-form-actions">
        <button type="button" class="pill-btn" id="pl-form-cancel">Cancel</button>
        <button type="submit" class="pill-btn primary" id="pl-form-create">${icon('i-plus')}<span>Create</span></button>
      </div>
    </form>`;
  const input = $('#pl-form-name');
  const submit = () => {
    const name = (input && input.value || '').trim();
    if (!name) {
      if (input) { input.focus(); input.classList.add('shake'); setTimeout(() => input.classList.remove('shake'), 400); }
      return;
    }
    Library.createPlaylist(name);
    closeModal();
    toast(`Created “${name}”`);
    if ((location.hash || '').startsWith('#/library')) route();
    else go('#/library');
  };
  $('#pl-form').addEventListener('submit', (e) => { e.preventDefault(); submit(); });
  $('#pl-form-cancel').addEventListener('click', closeModal);
  modal.classList.remove('hidden');
  setTimeout(() => input && input.focus(), 50);
}
function openRenamePlaylist(pid) {
  const pl = Library.playlists.find((p) => p.id === pid);
  if (!pl) return;
  const modal = $('#modal');
  const body = $('#modal-body');
  const actions = $('.modal-actions');
  $('#modal-title').textContent = 'Rename playlist';
  if (actions) actions.classList.add('hidden');
  body.innerHTML = `<form class="pl-form" id="rn-form" autocomplete="off">
      <div class="pl-form-cover" aria-hidden="true">${icon('i-note')}</div>
      <label class="pl-form-label" for="rn-name">Playlist name</label>
      <input id="rn-name" class="pl-form-input" type="text" maxlength="80" value="${esc(pl.name)}" />
      <div class="pl-form-actions">
        <button type="button" class="pill-btn" id="rn-cancel">Cancel</button>
        <button type="submit" class="pill-btn primary">Save</button>
      </div>
    </form>`;
  const input = $('#rn-name');
  $('#rn-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const name = (input.value || '').trim();
    if (!name) { input.classList.add('shake'); setTimeout(() => input.classList.remove('shake'), 400); return; }
    Library.renamePlaylist(pid, name);
    closeModal();
    toast('Playlist renamed');
    route();
  });
  $('#rn-cancel').addEventListener('click', closeModal);
  modal.classList.remove('hidden');
  setTimeout(() => { if (input) { input.focus(); input.select(); } }, 50);
}
function openDeletePlaylist(pid) {
  const pl = Library.playlists.find((p) => p.id === pid);
  if (!pl) return;
  const modal = $('#modal');
  const body = $('#modal-body');
  const actions = $('.modal-actions');
  $('#modal-title').textContent = 'Delete playlist';
  if (actions) actions.classList.add('hidden');
  body.innerHTML = `<div class="pl-form">
      <div class="pl-form-cover im" aria-hidden="true">${icon('i-trash')}</div>
      <div class="pl-form-hint">Delete “${esc(pl.name)}”? This can’t be undone. The songs themselves stay in YouTube Music.</div>
      <div class="pl-form-actions">
        <button type="button" class="pill-btn" id="dlpl-cancel">Cancel</button>
        <button type="button" class="pill-btn primary" id="dlpl-go">${icon('i-trash')}<span>Delete</span></button>
      </div>
    </div>`;
  $('#dlpl-cancel').addEventListener('click', closeModal);
  $('#dlpl-go').addEventListener('click', () => {
    Library.deletePlaylist(pid);
    closeModal();
    toast('Playlist deleted');
    go('#/library');
  });
  modal.classList.remove('hidden');
}

/* ================= add-to-playlist modal ================= */
function openAddToPlaylist(song) {
  const modal = $('#modal');
  const body = $('#modal-body');
  const actions = $('.modal-actions');
  if (actions) actions.classList.remove('hidden');
  $('#modal-title').textContent = 'Add to playlist';
  const inPlaylist = (p) => p.tracks.some((t) => t.videoId === song.videoId);
  const render = () => {
    const pls = Library.playlists;
    const liked = Library.isFav(song.videoId);
    const showFilter = pls.length > 6;
    body.innerHTML = `<div class="q-modal-row">
        <button class="pill-btn" id="q-playnext">${icon('i-next')}<span>Play next</span></button>
        <button class="pill-btn" id="q-add">${icon('i-queue')}<span>Add to queue</span></button>
      </div>
      <input id="newpl-name" placeholder="New playlist name…">
      <button class="pill-btn primary" id="newpl-create" style="margin-bottom:12px">Create & add</button>
      <div class="pl-list-label">Your playlists</div>
      ${showFilter ? `<input id="pl-filter" class="pl-filter" placeholder="Find a playlist…" autocomplete="off">` : ''}
      <button type="button" class="modal-row pl-pick" data-liked="1">
        <span class="pl-pick-ph liked">${icon('i-heart-f')}</span>
        <span class="pl-pick-meta"><span class="pl-pick-name">Liked Songs</span><span class="pl-pick-count">${Library.favorites.length} song${Library.favorites.length === 1 ? '' : 's'}</span></span>
        <span class="pl-check">${liked ? icon('i-heart-f') : ''}</span>
      </button>
      <div id="pl-pick-list">${pls.map((p) => {
        const cover = p.cover || (p.tracks[0] && p.tracks[0].thumbnail);
        const n = p.tracks.length;
        const has = inPlaylist(p);
        return `<button type="button" class="modal-row pl-pick${has ? ' in' : ''}" data-id="${p.id}" data-name="${esc(p.name.toLowerCase())}">
          ${cover ? `<img class="pl-pick-art" src="${esc(cover)}" alt="">` : `<span class="pl-pick-ph">${icon('i-note')}</span>`}
          <span class="pl-pick-meta"><span class="pl-pick-name">${esc(p.name)}</span><span class="pl-pick-count">${has ? 'Added · ' : ''}${n} song${n === 1 ? '' : 's'}</span></span>
          <span class="pl-check">${has ? icon('i-plus') : ''}</span>
        </button>`;
      }).join('') || '<div class="empty-note">No playlists yet</div>'}</div>`;
    $('#q-playnext').addEventListener('click', () => { queueSong(song, true); closeModal(); });
    $('#q-add').addEventListener('click', () => { queueSong(song, false); closeModal(); });
    $('#newpl-create').addEventListener('click', () => {
      const name = $('#newpl-name').value.trim();
      if (!name) return;
      const pl = Library.createPlaylist(name);
      Library.addToPlaylist(pl.id, song);
      toast(`Added to "${name}"`);
      modal.classList.add('hidden');
    });
    // Liked Songs row toggles favorite
    const likedRow = $('.pl-pick[data-liked]', body);
    if (likedRow) likedRow.addEventListener('click', () => { Library.toggleFav(song); closeModal(); });
    // playlist rows: toggle membership (add if absent, remove if already in)
    $$('.pl-pick[data-id]', body).forEach((r) => r.addEventListener('click', () => {
      const pl = Library.playlists.find((p) => p.id === r.dataset.id);
      if (!pl) return;
      if (inPlaylist(pl)) { Library.removeFromPlaylist(pl.id, song.videoId); toast(`Removed from "${pl.name}"`); }
      else { Library.addToPlaylist(pl.id, song); toast(`Added to "${pl.name}"`); }
      render(); // refresh indicators in place
    }));
    const filter = $('#pl-filter', body);
    if (filter) filter.addEventListener('input', () => {
      const q = filter.value.trim().toLowerCase();
      $$('#pl-pick-list .pl-pick', body).forEach((r) => {
        r.style.display = !q || (r.dataset.name || '').includes(q) ? '' : 'none';
      });
    });
  };
  render();
  modal.classList.remove('hidden');
}
$('#modal-cancel').addEventListener('click', closeModal);
$('#modal').addEventListener('click', (e) => { if (e.target.id === 'modal') closeModal(); });

/* ================= wire up controls ================= */
$('#mini-play').addEventListener('click', (e) => { e.stopPropagation(); togglePlay(); });
$('#mini-next').addEventListener('click', (e) => { e.stopPropagation(); nextTrack(false); });
$('#mini-prev').addEventListener('click', (e) => { e.stopPropagation(); prevTrack(); });
$('#mini-like').addEventListener('click', (e) => { e.stopPropagation(); if (Player.current) Library.toggleFav(Player.current); });
/* open Now Playing from art / title / expand button (Spotify behaviour) */
const openNP = (e) => {
  e.stopPropagation();
  Player.pending = null;
  renderNowPlaying();
  renderPlayButtons();
  updateLikeButtons();
  openNowPlaying();
};
$('#mini-art').addEventListener('click', openNP);
$('.mini-meta').addEventListener('click', openNP);
$('#mini-open').addEventListener('click', openNP);
const openQueue = (e) => { e.stopPropagation(); openNowPlaying(); switchNPTab('queue'); };
$('#mini-queue').addEventListener('click', openQueue);
$('#mini-queue-m').addEventListener('click', openQueue);
const miniLyricsBtn = $('#mini-lyrics');
if (miniLyricsBtn) miniLyricsBtn.addEventListener('click', (e) => { e.stopPropagation(); openNowPlaying(); switchNPTab('lyrics'); });
/* shuffle / repeat on the bar (synced with Now Playing buttons) */
$('#mini-shuffle').addEventListener('click', (e) => {
  e.stopPropagation();
  Player.shuffle = !Player.shuffle;
  $('#mini-shuffle').classList.toggle('on', Player.shuffle);
  $('#np-shuffle').classList.toggle('on', Player.shuffle);
  toast(Player.shuffle ? 'Shuffle on' : 'Shuffle off');
});
$('#mini-repeat').addEventListener('click', (e) => {
  e.stopPropagation();
  Player.repeat = (Player.repeat + 1) % 3;
  const on = Player.repeat > 0;
  const ic = icon(Player.repeat === 2 ? 'i-repeat-1' : 'i-repeat');
  $('#mini-repeat').classList.toggle('on', on); $('#mini-repeat').innerHTML = ic;
  $('#np-repeat').classList.toggle('on', on); $('#np-repeat').innerHTML = ic;
  persistQueue();
  toast(['Repeat off', 'Repeat all', 'Repeat one'][Player.repeat]);
});
/* ---- volume + mute (single source of truth) ---- */
function volumeIconId(vol, muted) {
  if (muted || vol <= 0) return 'i-volume-mute';
  if (vol < 50) return 'i-volume-low';
  return 'i-volume';
}
function applyVolumeUI() {
  const vol = Player.muted ? 0 : Number(store.get('vol', 100));
  if (Player.yt && Player.ready) { try { Player.yt.setVolume(vol); } catch {} }
  const la = localAudio();
  if (la) la.volume = Math.max(0, Math.min(1, vol / 100));
  const mv = $('#mini-volume'); if (mv) mv.value = vol;
  const nv = $('#np-volume'); if (nv) nv.value = vol;
  const icId = volumeIconId(Number(store.get('vol', 100)), Player.muted);
  $$('#mini-mute use, #np-mute use').forEach((u) => u.setAttribute('href', '#' + icId));
  [$('#mini-mute'), $('#np-mute')].forEach((b) => {
    if (!b) return;
    b.classList.toggle('on', Player.muted);
    b.title = Player.muted ? 'Unmute (M)' : 'Mute (M)';
  });
}
function toggleMute() {
  if (!Player.muted) {
    // mute: remember current volume, then zero it
    Player.preMuteVol = Number(store.get('vol', 100)) || 0;
    Player.muted = true;
  } else {
    // unmute: if stored volume is 0, restore to the pre-mute level (or 100)
    Player.muted = false;
    if (Number(store.get('vol', 100)) <= 0) store.set('vol', Player.preMuteVol > 0 ? Player.preMuteVol : 100);
  }
  store.set('muted', Player.muted);
  applyVolumeUI();
  toast(Player.muted ? 'Muted' : 'Unmuted');
}
/* dragging either slider sets the real volume and clears mute */
function onVolumeInput(value) {
  const v = Math.max(0, Math.min(100, Number(value) || 0));
  store.set('vol', v);
  Player.muted = v <= 0;
  store.set('muted', Player.muted);
  if (v > 0) Player.preMuteVol = v;
  applyVolumeUI();
}
/* volume on the bar */
$('#mini-volume').addEventListener('input', (e) => onVolumeInput(e.target.value));
$('#mini-mute').addEventListener('click', (e) => { e.stopPropagation(); toggleMute(); });
/* click-to-seek on the bar */
$('#mini-bar').addEventListener('click', (e) => {
  if (Player.cued) return;
  const r = e.currentTarget.getBoundingClientRect();
  const frac = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
  const dur = activeDuration();
  if (dur) activeSeekTo(frac * dur);
});
$('#np-close').addEventListener('click', closeNowPlaying);
$('#np-play').addEventListener('click', toggleNowPlayingPlay);
$('#np-next').addEventListener('click', () => nextTrack(false));
$('#np-prev').addEventListener('click', prevTrack);
$('#np-like').addEventListener('click', () => focusedSong() && Library.toggleFav(focusedSong()));
$('#np-playnext').addEventListener('click', () => {
  const s = focusedSong();
  if (!s) return;
  queueSong(s, true);
  Player.pending = null;
  renderNowPlaying();
  renderPlayButtons();
  updateLikeButtons();
  switchNPTab('queue');
});
$('#np-queueadd').addEventListener('click', () => {
  const s = focusedSong();
  if (!s) return;
  queueSong(s, false);
  Player.pending = null;
  renderNowPlaying();
  renderPlayButtons();
  updateLikeButtons();
  switchNPTab('queue');
});
$('#np-addpl').addEventListener('click', () => focusedSong() && openAddToPlaylist(focusedSong()));
$('#np-download').addEventListener('click', () => focusedSong() && downloadSong(focusedSong()));
$('#np-shuffle').addEventListener('click', function () {
  Player.shuffle = !Player.shuffle;
  this.classList.toggle('on', Player.shuffle);
  $('#mini-shuffle').classList.toggle('on', Player.shuffle);
  persistQueue();
  toast(Player.shuffle ? 'Shuffle on' : 'Shuffle off');
});
$('#np-repeat').addEventListener('click', function () {
  Player.repeat = (Player.repeat + 1) % 3;
  const on = Player.repeat > 0;
  const ic = icon(Player.repeat === 2 ? 'i-repeat-1' : 'i-repeat');
  this.classList.toggle('on', on); this.innerHTML = ic;
  $('#mini-repeat').classList.toggle('on', on); $('#mini-repeat').innerHTML = ic;
  persistQueue();
  toast(['Repeat off', 'Repeat all', 'Repeat one'][Player.repeat]);
});
$('#np-speed').addEventListener('click', cycleSpeed);
$('#np-float').addEventListener('click', toggleFloatWidget);
$('#mini-float').addEventListener('click', (e) => { e.stopPropagation(); toggleFloatWidget(); });
$('#np-quality').addEventListener('click', toggleQuality);
$('#np-sb').addEventListener('click', toggleSB);
$('#np-volume').addEventListener('input', (e) => onVolumeInput(e.target.value));
$('#np-mute').addEventListener('click', (e) => { e.stopPropagation(); toggleMute(); });
$('#np-lyric-preview').addEventListener('click', () => switchNPTab('lyrics'));
$('#np-sleep').addEventListener('click', openSleepTimer);
const npShare = $('#np-share');
if (npShare) npShare.addEventListener('click', () => shareSong(focusedSong()));
const npMore = $('#np-more');
if (npMore) npMore.addEventListener('click', openNowPlayingMore);
$('#np-artist').addEventListener('click', (e) => { e.stopPropagation(); goToArtist(focusedSong()); });

let seekDragging = false;
const range = $('#np-range');
range.addEventListener('input', () => { seekDragging = true; });
range.addEventListener('change', () => {
  seekDragging = false;
  if (isPreviewing()) return;
  const dur = activeDuration();
  if (dur) activeSeekTo((range.value / 1000) * dur);
});

function switchNPTab(name) {
  $$('.np-tab').forEach((t) => t.classList.toggle('active', t.dataset.nptab === name));
  $$('.np-pane').forEach((p) => p.classList.toggle('active', p.id === 'np-' + name));
  if (name === 'related') loadRelated();
  if (name === 'lyrics') { lastLyricIdx = -2; updateLyricsTransButton(); }
  if (name === 'queue') renderQueue();
}
$$('.np-tab').forEach((t) => t.addEventListener('click', () => switchNPTab(t.dataset.nptab)));

/* ---- karaoke (big lyrics) mode ---- */
function applyKaraoke() {
  const on = !!store.get('karaoke', false);
  const pane = $('#np-lyrics');
  if (pane) pane.classList.toggle('karaoke', on);
  const btn = $('#lyrics-karaoke');
  if (btn) {
    btn.classList.toggle('on', on);
    btn.title = on ? 'Karaoke mode on — tap for normal lyrics' : 'Karaoke mode — bigger lyrics';
  }
}
function toggleKaraoke() {
  store.set('karaoke', !store.get('karaoke', false));
  applyKaraoke();
  lastLyricIdx = -2; // force re-highlight/scroll with the new sizing
  toast(store.get('karaoke', false) ? 'Karaoke mode on' : 'Karaoke mode off');
}
const karaokeBtn = $('#lyrics-karaoke');
if (karaokeBtn) karaokeBtn.addEventListener('click', toggleKaraoke);
const lyricsTransBtn = $('#lyrics-trans-btn');
if (lyricsTransBtn) lyricsTransBtn.addEventListener('click', () => openLanguageModal('lyrics'));
const langToggleBtn = $('#lang-toggle');
if (langToggleBtn) langToggleBtn.addEventListener('click', () => openLanguageModal('app'));

document.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
  if (e.code === 'Space') { e.preventDefault(); togglePlay(); }
  if (e.code === 'ArrowRight' && e.shiftKey) nextTrack(false);
  if (e.code === 'ArrowLeft' && e.shiftKey) prevTrack();
  if (e.code === 'Escape') {
    if ($('#driving-mode') && !$('#driving-mode').classList.contains('hidden')) closeDrivingMode();
    else if ($('#modal') && !$('#modal').classList.contains('hidden')) closeModal();
    else closeNowPlaying();
  }
  if (e.code === 'KeyL') toggleTheme();
  if (e.code === 'KeyM') toggleMute();
  if (e.code === 'KeyP') { e.preventDefault(); toggleFloatWidget(); }
});

/* topbar back / forward (Spotify chrome) */
$('#nav-back').addEventListener('click', () => history.back());
$('#nav-fwd').addEventListener('click', () => history.forward());
/* collapse / expand the desktop sidebar (Spotify). A dedicated button in the
   library header toggles it; the "Your Library" title navigates to the page. */
function setSidebarCollapsed(on) {
  document.body.classList.toggle('lib-collapsed', !!on);
  store.set('lib_collapsed', !!on);
  const c = $('#lib-collapse');
  if (c) c.title = on ? 'Expand your library' : 'Collapse your library';
  const t = $('#lib-title-btn');
  if (t) t.title = on ? 'Expand your library' : 'Open your library';
}
const libCollapseBtn = $('#lib-collapse');
if (libCollapseBtn) libCollapseBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  setSidebarCollapsed(!document.body.classList.contains('lib-collapsed'));
});
$('#lib-title-btn').addEventListener('click', () => {
  // while collapsed, the library icon is the only control — use it to expand;
  // otherwise it opens the library page
  if (document.body.classList.contains('lib-collapsed')) setSidebarCollapsed(false);
  else go('#/library');
});
if (store.get('lib_collapsed', false)) setSidebarCollapsed(true);
const sideQBtn = $('#side-queue-btn');
if (sideQBtn) sideQBtn.addEventListener('click', () => { openNowPlaying(); switchNPTab('queue'); });
const sideQClr = $('#side-q-clear');
if (sideQClr) sideQClr.addEventListener('click', (e) => { e.stopPropagation(); clearUserQueue(); });
$('#miniplayer').addEventListener('click', (e) => {
  if (e.target.closest('button, input, .pb-bar, .pb-seek')) return;
  Player.pending = null;
  renderNowPlaying();
  renderPlayButtons();
  updateLikeButtons();
  openNowPlaying();
});
(() => {
  const np = $('#nowplaying');
  let startY = 0;
  np.addEventListener('touchstart', (e) => { startY = e.changedTouches[0].clientY; }, { passive: true });
  np.addEventListener('touchend', (e) => {
    const dy = e.changedTouches[0].clientY - startY;
    if (dy > 90 && window.innerWidth < 1100) closeNowPlaying();
  }, { passive: true });
})();

/* ================= floating widget / Picture-in-Picture ================= */
Player.pipWin = null;
Player.floatOn = false;

const FW_CSS = `
  :root { color-scheme: dark; }
  html, body { margin: 0; height: 100%; background: #121212; color: #fff;
    font-family: Figtree, Segoe UI, sans-serif; overflow: hidden; }
  html[data-theme="light"] { color-scheme: light; }
  html[data-theme="light"] body { background: #fff; color: #121212; }
  #float-widget {
    display: flex; align-items: center; gap: 10px; height: 100%;
    padding: 10px 12px; box-sizing: border-box;
    background: linear-gradient(135deg, #1a1a1a, #121212);
  }
  html[data-theme="light"] #float-widget { background: linear-gradient(135deg, #f4f4f4, #fff); }
  #fw-art { width: 72px; height: 72px; border-radius: 8px; object-fit: cover; background: #282828; flex-shrink: 0; }
  .fw-meta { min-width: 0; flex: 1; }
  #fw-title { font-size: 14px; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  #fw-artist { font-size: 12px; opacity: .65; margin-top: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  #fw-lyric { margin-top: 5px; font-size: 12px; font-weight: 700; color: #1ed760; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; cursor: pointer; line-height: 1.3; }
  #fw-lyric:empty { display: none; }
  .fw-bar { margin-top: 8px; height: 4px; background: rgba(255,255,255,.22); border-radius: 99px; cursor: pointer; overflow: hidden; }
  html[data-theme="light"] .fw-bar { background: rgba(0,0,0,.18); }
  #fw-fill { height: 100%; width: 0; background: #1ed760; border-radius: 99px; }
  .fw-controls { display: flex; align-items: center; gap: 2px; }
  .fw-btn { width: 32px; height: 32px; border: none; background: none; color: inherit; border-radius: 50%;
    display: flex; align-items: center; justify-content: center; cursor: pointer; }
  .fw-btn:hover { background: rgba(255,255,255,.1); }
  .fw-play { width: 38px; height: 38px; background: #fff; color: #000; }
  html[data-theme="light"] .fw-play { background: #121212; color: #fff; }
  .fw-btn .ic { width: 16px; height: 16px; fill: currentColor; display: block; }
  .hidden { display: none !important; }
`;

function widgetDocs() {
  const docs = [document];
  if (Player.pipWin && !Player.pipWin.closed) docs.push(Player.pipWin.document);
  return docs;
}
function syncFloatWidget() {
  const s = Player.current;
  const playing = activeIsPlaying();
  const ic = icon(playing ? 'i-pause' : 'i-play');
  for (const doc of widgetDocs()) {
    const art = doc.getElementById('fw-art');
    const title = doc.getElementById('fw-title');
    const artist = doc.getElementById('fw-artist');
    const play = doc.querySelector('[data-fw="play"]');
    if (art && s) art.src = safeCover(s.thumbnail) || COVER_PH;
    if (title) title.textContent = s ? s.title : '—';
    if (artist) artist.textContent = s ? (s.artist || s.subtitle || '') : '—';
    if (play) play.innerHTML = ic;
  }
  $('#mini-float')?.classList.toggle('on', Player.floatOn);
  $('#np-float')?.classList.toggle('on', Player.floatOn);
  syncNpMore();
  if (s && s.thumbnail) loadPipArt(s.thumbnail);
}
function syncFloatLyric(text) {
  const t = text || '';
  for (const doc of widgetDocs()) {
    const el = doc.getElementById('fw-lyric');
    if (el) el.textContent = t;
  }
}
function syncFloatProgress(pct) {
  for (const doc of widgetDocs()) {
    const fill = doc.getElementById('fw-fill');
    if (fill) fill.style.width = (pct || 0) + '%';
  }
}
function bindFloatWidget(rootDoc) {
  const root = rootDoc.getElementById('float-widget');
  if (!root || root._fwBound) return;
  root._fwBound = true;
  root.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-fw]');
    if (!btn) return;
    e.stopPropagation();
    const act = btn.dataset.fw;
    if (act === 'play') togglePlay();
    else if (act === 'prev') prevTrack();
    else if (act === 'next') nextTrack(false);
    else if (act === 'close') closeFloatWidget();
  });
  root.querySelector('#fw-bar')?.addEventListener('click', (e) => {
    e.stopPropagation();
    const r = e.currentTarget.getBoundingClientRect();
    const frac = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
    const dur = activeDuration();
    if (dur) activeSeekTo(frac * dur);
  });
  root.querySelector('#fw-art')?.addEventListener('dblclick', () => {
    closeNowPlaying();
    openNowPlaying();
  });
  root.querySelector('#fw-lyric')?.addEventListener('click', (e) => {
    e.stopPropagation();
    openNowPlaying();
    switchNPTab('lyrics');
  });
}

function enableDrag(el) {
  if (el._fwDrag) return;
  el._fwDrag = true;
  const saved = store.get('fw_pos', null);
  if (saved && Number.isFinite(saved.l) && Number.isFinite(saved.t)) {
    el.style.left = saved.l + 'px';
    el.style.top = saved.t + 'px';
    el.style.right = 'auto';
    el.style.bottom = 'auto';
  } else {
    el.style.right = '16px';
    el.style.bottom = '24px';
    el.style.left = 'auto';
    el.style.top = 'auto';
  }
  let drag = null;
  const down = (e) => {
    if (e.target.closest('button, .fw-bar')) return;
    const r = el.getBoundingClientRect();
    const pt = e.touches ? e.touches[0] : e;
    drag = { dx: pt.clientX - r.left, dy: pt.clientY - r.top };
    el.classList.add('dragging');
  };
  const move = (e) => {
    if (!drag) return;
    const pt = e.touches ? e.touches[0] : e;
    const x = Math.max(8, Math.min(window.innerWidth - el.offsetWidth - 8, pt.clientX - drag.dx));
    const y = Math.max(8, Math.min(window.innerHeight - el.offsetHeight - 8, pt.clientY - drag.dy));
    el.style.left = x + 'px';
    el.style.top = y + 'px';
    el.style.right = 'auto';
    el.style.bottom = 'auto';
    if (e.cancelable) e.preventDefault();
  };
  const up = () => {
    if (!drag) return;
    drag = null;
    el.classList.remove('dragging');
    const r = el.getBoundingClientRect();
    store.set('fw_pos', { l: r.left, t: r.top });
  };
  el.addEventListener('pointerdown', down);
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', up);
  el.addEventListener('touchstart', down, { passive: true });
  window.addEventListener('touchmove', move, { passive: false });
  window.addEventListener('touchend', up);
}

async function openPipWidget() {
  if (!('documentPictureInPicture' in window)) return false;
  try {
    if (Player.pipWin && !Player.pipWin.closed) { Player.pipWin.close(); Player.pipWin = null; }
    const pip = await documentPictureInPicture.requestWindow({ width: 400, height: 120 });
    Player.pipWin = pip;
    pip.document.documentElement.setAttribute('data-theme', currentTheme());
    const st = pip.document.createElement('style');
    st.textContent = FW_CSS;
    pip.document.head.appendChild(st);
    const sprite = document.querySelector('body > svg');
    if (sprite) pip.document.body.appendChild(sprite.cloneNode(true));
    const widget = $('#float-widget').cloneNode(true);
    widget.id = 'float-widget';
    widget.classList.remove('hidden');
    widget.style.cssText = '';
    pip.document.body.appendChild(widget);
    bindFloatWidget(pip.document);
    syncFloatWidget();
    syncFloatLyric(currentLyricText());
    pip.addEventListener('pagehide', () => {
      if (Player.pipWin === pip) Player.pipWin = null;
      onPopupClosed(); // user closed the popup window: end popup mode, restore the player bar
    });
    return true;
  } catch {
    return false;
  }
}


let pipArtImg = null;
/* ---- player-bar accent from the current cover (Spotify-style) ----
   Reads the dominant colour of the cover and tints the player bar with it.
   The cover is loaded through /api/thumb so the canvas isn't CORS-tainted. */
let _tintSrc = '';
const _tintCache = new Map();
/* Extract a cover's dominant colour and write it to a CSS var.
   Two independent targets:
   --player-accent : the player bar (follows the PLAYING track)
   --np-accent     : the Now Playing screen (follows the DISPLAYED track, incl. preview) */
const _tintState = {
  '--player-accent': { src: '' },
  '--np-accent': { src: '' },
};
function setAccentVar(name, rgb) {
  const root = document.documentElement;
  if (!rgb) root.style.removeProperty(name);
  else root.style.setProperty(name, `${rgb[0]}, ${rgb[1]}, ${rgb[2]}`);
}
function coverAccentVar(name, url) {
  const st = _tintState[name];
  if (!url) { setAccentVar(name, null); st.src = ''; return; }
  if (url === st.src) return; // already applied for this cover
  st.src = url;
  if (_tintCache.has(url)) { setAccentVar(name, _tintCache.get(url)); return; }
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    if (url !== st.src) return; // a newer cover took over
    try {
      const n = 16; // tiny sample grid — fast and smooths out noise
      const c = document.createElement('canvas');
      c.width = n; c.height = n;
      const ctx = c.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(img, 0, 0, n, n);
      const data = ctx.getImageData(0, 0, n, n).data;
      let r = 0, g = 0, b = 0, count = 0;
      for (let i = 0; i < data.length; i += 4) {
        const pr = data[i], pg = data[i + 1], pb = data[i + 2], pa = data[i + 3];
        if (pa < 125) continue;
        const max = Math.max(pr, pg, pb), min = Math.min(pr, pg, pb);
        // skip near-black, near-white, and greys so we pick an actual colour
        if (max < 24 || min > 232 || max - min < 12) continue;
        r += pr; g += pg; b += pb; count++;
      }
      let rgb;
      if (count) rgb = [Math.round(r / count), Math.round(g / count), Math.round(b / count)];
      else rgb = [80, 80, 80]; // fallback neutral when the art is flat/mono
      _tintCache.set(url, rgb);
      if (url === st.src) setAccentVar(name, rgb);
    } catch { setAccentVar(name, null); }
  };
  img.onerror = () => { if (url === st.src) setAccentVar(name, null); };
  img.src = '/api/thumb?url=' + encodeURIComponent(url);
}
// player bar: follows the playing track
function coverAccent(url) { coverAccentVar('--player-accent', url); }
// Now Playing screen: follows the displayed track (preview-aware)
function npAccent(url) { coverAccentVar('--np-accent', url); }
let pipArtSrc = '';
function loadPipArt(url) {
  if (!url || url === pipArtSrc) return;
  pipArtSrc = url;
  const img = new Image();
  img.onload = () => { pipArtImg = img; drawPipFrame(); };
  img.onerror = () => { pipArtImg = null; };
  img.src = '/api/thumb?url=' + encodeURIComponent(url);
}
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function currentLyricText() {
  const L = Player.lyrics;
  if (!L) return '';
  if (L.lines && L.lines.length) {
    const cur = activeCurrentTime() + getLyricsOffset();
    let idx = -1;
    for (let i = 0; i < L.lines.length; i++) {
      if (cur >= L.lines[i].t - 0.2) idx = i;
      else break;
    }
    return idx >= 0 ? (L.lines[idx].text || '') : '';
  }
  if (L.plain) return String(L.plain).split('\n').map((x) => x.trim()).find(Boolean) || '';
  return '';
}
function wrapCanvasText(ctx, text, maxWidth) {
  const raw = String(text || '').trim() || '♪';
  const words = raw.split(/\s+/);
  const out = [];
  let line = '';
  for (const w of words) {
    const t = line ? `${line} ${w}` : w;
    if (line && ctx.measureText(t).width > maxWidth) {
      out.push(line);
      line = w;
    } else line = t;
  }
  if (line) out.push(line);
  return out.slice(0, 4);
}
function currentLyricIndex() {
  const L = Player.lyrics;
  if (!L || !L.lines || !L.lines.length) return -1;
  const cur = activeCurrentTime() + getLyricsOffset();
  let idx = -1;
  for (let i = 0; i < L.lines.length; i++) {
    if (cur >= L.lines[i].t - 0.2) idx = i;
    else break;
  }
  return idx;
}
function pipLyricLines() {
  const L = Player.lyrics;
  if (L && L.lines && L.lines.length) return L.lines.map((l) => l.text || '♪');
  if (L && L.plain) return String(L.plain).split(/\n/).map((x) => x.trim()).filter(Boolean);
  return [];
}
function drawPipFrame() {
  const canvas = $('#pip-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const w = canvas.width, h = canvas.height;
  const s = Player.current;
  if (s && s.thumbnail) loadPipArt(s.thumbnail);
  ctx.fillStyle = '#070707';
  ctx.fillRect(0, 0, w, h);
  if (pipArtImg) {
    ctx.save();
    ctx.globalAlpha = 0.22;
    const scale = Math.max(w / pipArtImg.width, h / pipArtImg.height);
    const dw = pipArtImg.width * scale, dh = pipArtImg.height * scale;
    ctx.drawImage(pipArtImg, (w - dw) / 2, (h - dh) / 2, dw, dh);
    ctx.restore();
    ctx.fillStyle = 'rgba(0,0,0,0.62)';
    ctx.fillRect(0, 0, w, h);
  }
  const lines = pipLyricLines();
  const maxW = w - 48;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (!lines.length) {
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.font = '700 26px Figtree, Segoe UI, sans-serif';
    ctx.fillText('No lyrics', w / 2, h / 2, maxW);
    return;
  }
  let idx = currentLyricIndex();
  if (idx < 0) {
    try {
      const dur = activeDuration();
      const cur = activeCurrentTime();
      idx = dur ? Math.min(lines.length - 1, Math.floor((cur / dur) * lines.length)) : 0;
    } catch { idx = 0; }
  }
  const from = Math.max(0, idx - 3);
  const to = Math.min(lines.length - 1, idx + 5);
  const blocks = [];
  for (let i = from; i <= to; i++) {
    const active = i === idx;
    ctx.font = active ? '800 30px Figtree, Segoe UI, sans-serif' : '600 20px Figtree, Segoe UI, sans-serif';
    const wrapped = wrapCanvasText(ctx, lines[i], maxW);
    const lh = active ? 38 : 28;
    blocks.push({ i, active, wrapped, lh, h: wrapped.length * lh });
  }
  const activeBlock = blocks.find((b) => b.active) || blocks[0];
  let yOff = 0;
  for (const b of blocks) {
    if (b.active) break;
    yOff += b.h + 12;
  }
  let y = h / 2 - yOff - (activeBlock.h / 2);
  for (const b of blocks) {
    ctx.font = b.active ? '800 30px Figtree, Segoe UI, sans-serif' : '600 20px Figtree, Segoe UI, sans-serif';
    ctx.fillStyle = b.active ? '#1ed760' : (b.i < idx ? 'rgba(255,255,255,0.40)' : 'rgba(255,255,255,0.26)');
    let ly = y + b.lh / 2;
    for (const t of b.wrapped) {
      ctx.fillText(t, w / 2, ly, maxW);
      ly += b.lh;
    }
    y += b.h + 12;
  }
}

async function startSystemPip() {
  const video = $('#pip-video');
  const canvas = $('#pip-canvas');
  if (!video || !canvas) return false;
  if (!document.pictureInPictureEnabled && !video.webkitSetPresentationMode) return false;
  try {
    drawPipFrame();
    if (!video.srcObject) video.srcObject = canvas.captureStream(15);
    video.muted = true;
    video.playsInline = true;
    await video.play();
    if (document.pictureInPictureElement) {
      await document.exitPictureInPicture();
    }
    if (video.requestPictureInPicture) {
      await video.requestPictureInPicture();
    } else if (video.webkitSetPresentationMode) {
      video.webkitSetPresentationMode('picture-in-picture');
    } else {
      return false;
    }
    // closing is handled by the leavepictureinpicture listener (onPopupClosed)
    return true;
  } catch {
    return false;
  }
}

async function openFloatWidget() {
  if (!Player.current) { toast('Play a song first'); return; }
  if (Player._floatBusy) return; // already opening; ignore repeated taps
  Player._floatBusy = true;
  try {
    Player.floatOn = true;
    closeNowPlaying();
    document.body.classList.add('float-mode');
    drawPipFrame();
    const sysOk = await startSystemPip();
    const docOk = sysOk ? false : await openPipWidget();
    const el = $('#float-widget');
    if (sysOk) {
      el.classList.add('hidden');
      syncPipVideo();
      toast('Widget di recent apps — buka aplikasi lain, musik tetap jalan');
    } else if (docOk) {
      el.classList.add('hidden');
      toast('Widget floating — stays on top');
    } else {
      el.classList.remove('hidden');
      enableDrag(el);
      bindFloatWidget(document);
      clampFloatWidget();
      toast('Floating widget — drag to move');
    }
    syncFloatWidget();
  } finally {
    Player._floatBusy = false;
  }
}
function closeFloatWidget() {
  Player.floatOn = false;
  document.body.classList.remove('float-mode');
  $('#float-widget').classList.add('hidden');
  if (Player.pipWin && !Player.pipWin.closed) {
    try { Player.pipWin.close(); } catch {}
  }
  Player.pipWin = null;
  if (document.pictureInPictureElement) {
    document.exitPictureInPicture().catch(() => {});
  }
  const video = $('#pip-video');
  if (video && video.webkitSetPresentationMode && video.webkitPresentationMode === 'picture-in-picture') {
    try { video.webkitSetPresentationMode('inline'); } catch {}
  }
  syncFloatWidget();
}
function toggleFloatWidget() {
  if (Player._floatBusy) return; // wait for the current open to finish
  if (Player.floatOn) closeFloatWidget();
  else openFloatWidget();
}

/* Closing the popup window (OS PiP close button, Document PiP close, or iOS
   leaving PiP) ends popup mode so the normal player bar comes back. Ignored
   while openFloatWidget is swapping windows. */
function onPopupClosed() {
  if (Player._floatBusy || !Player.floatOn) return;
  closeFloatWidget();
}
/* Keep the in-page widget inside the viewport (e.g. after rotating the phone,
   or a position saved on a bigger screen). */
function clampFloatWidget() {
  const el = $('#float-widget');
  if (!el || el.classList.contains('hidden')) return;
  if (!el.style.left || el.style.left === 'auto') return; // anchored bottom-right, always visible
  const x = Math.max(8, Math.min(window.innerWidth - el.offsetWidth - 8, parseFloat(el.style.left) || 0));
  const y = Math.max(8, Math.min(window.innerHeight - el.offsetHeight - 8, parseFloat(el.style.top) || 0));
  el.style.left = x + 'px';
  el.style.top = y + 'px';
}
window.addEventListener('resize', clampFloatWidget);

/* System PiP shows a muted canvas video. Its play/pause button must control
   the music, and its icon must match the music state. Both directions are
   idempotent, so syncing one side never loops back. */
function isSystemPipActive(video) {
  return !!video && (document.pictureInPictureElement === video || video.webkitPresentationMode === 'picture-in-picture');
}
function syncPipVideo() {
  const video = $('#pip-video');
  if (!isSystemPipActive(video) || !Player.current) return;
  const playing = activeIsPlaying();
  if (playing && video.paused) video.play().catch(() => {});
  else if (!playing && !video.paused) video.pause();
}
(() => {
  const video = $('#pip-video');
  if (!video) return;
  // Fallback for browsers that drive the PiP buttons via the <video> element
  // rather than Media Session. Play is handled immediately so it stays snappy;
  // pause is delayed + re-checked because closing the PiP window also pauses
  // the video, and that must NOT pause the music. userPlay/userPause are
  // idempotent, so firing alongside the Media Session handlers is harmless.
  video.addEventListener('play', () => {
    if (!isSystemPipActive(video) || video.paused || !Player.yt || !Player.ready) return;
    userPlay();
  });
  video.addEventListener('pause', () => setTimeout(() => {
    if (!isSystemPipActive(video) || !video.paused || !Player.yt || !Player.ready) return;
    userPause();
  }, 300));
  video.addEventListener('leavepictureinpicture', onPopupClosed);
  // iOS Safari reports PiP changes through this event instead
  video.addEventListener('webkitpresentationmodechanged', () => {
    if (video.webkitPresentationMode !== 'picture-in-picture') onPopupClosed();
  });
})();

/* While a popup (PiP / floating widget) is open and the page is hidden, the
   browser may refuse playVideo(). If the user wants playback (wantPlay) we keep
   retrying, capped so a browser that blocks background media isn't hammered. A
   deliberate pause clears wantPlay, so we never override the user. */
const PIP_RESUME_MAX = 20; // ~24s of retries at the 1.2s interval before giving up
function tryPipResume() {
  if (!Player.wantPlay || Player.cued || isOfflineSong()) return;
  if (!Player.yt || !Player.ready) return;
  const st = Player.yt.getPlayerState && Player.yt.getPlayerState();
  if (st === YT.PlayerState.PLAYING) { Player.pipResumeTries = 0; return; }
  if (Player.pipResumeTries >= PIP_RESUME_MAX) return;
  Player.pipResumeTries++;
  try { Player.yt.playVideo(); } catch {}
}
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) Player.pipResumeTries = 0; // fresh budget each time we come back
  tryPipResume();
});
setInterval(() => {
  if (document.hidden && Player.wantPlay && !Player.cued && !isOfflineSong()) tryPipResume();
}, 1500);
window.addEventListener('online', () => {
  if (!Player.wantPlay || Player.cued || isOfflineSong() || !Player.current || !Player.yt || !Player.ready) return;
  const st = Player.yt.getPlayerState && Player.yt.getPlayerState();
  if (st === YT.PlayerState.PLAYING) return;
  const cur = (Player.yt.getCurrentTime && Player.yt.getCurrentTime()) || 0;
  Player._stuckSince = 0;
  Player._stallStep = 0;
  toast(t('connection_restored'));
  try {
    Player.yt.loadVideoById({ videoId: Player.current.videoId, startSeconds: Math.max(0, cur), suggestedQuality: suggestedQuality() });
    Player.yt.setPlaybackRate(Player.speed);
    Player.yt.playVideo();
  } catch {}
});


/* PWA: register a minimal (no-cache) service worker so the app is installable.
   Also clear any legacy 'smw-' caches left by the old service worker. */
if ('serviceWorker' in navigator) {
  if (window.caches) caches.keys().then((ks) => ks.forEach((k) => k.startsWith('smw-') && caches.delete(k))).catch(() => {});
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}

/* ================= Custom Cover, Share Playlist, Equalizer, Gestures & PWA Install ================= */
function pickPlaylistCover(pid) {
  const inp = document.createElement('input');
  inp.type = 'file';
  inp.accept = 'image/*';
  inp.onchange = () => {
    const file = inp.files && inp.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const size = 240;
        const cv = document.createElement('canvas');
        cv.width = size; cv.height = size;
        const ctx = cv.getContext('2d');
        const min = Math.min(img.width, img.height);
        const sx = (img.width - min) / 2;
        const sy = (img.height - min) / 2;
        ctx.drawImage(img, sx, sy, min, min, 0, 0, size, size);
        const dataUrl = cv.toDataURL('image/jpeg', 0.82);
        const pls = Library.playlists;
        const pl = pls.find((p) => p.id === pid);
        if (!pl) return;
        pl.cover = dataUrl;
        store.set('pls', pls);
        renderSidebarLibrary();
        toast('Cover playlist diperbarui');
        route();
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  };
  inp.click();
}

function b64UrlEncode(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function b64UrlDecode(b64) {
  const pad = b64.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64.length + 3) % 4);
  const bin = atob(pad);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

async function shareLocalPlaylist(pl) {
  if (!pl || !pl.tracks.length) { toast('Playlist masih kosong'); return; }
  const payload = {
    n: pl.name,
    t: pl.tracks.slice(0, 60).map((s) => [s.videoId, s.title || '', s.artist || '']),
  };
  const encoded = b64UrlEncode(JSON.stringify(payload));
  const url = `${location.origin}${location.pathname}#/sharepl/${encoded}`;
  if (navigator.share) {
    try { await navigator.share({ title: pl.name, text: `Playlist Bre Music: ${pl.name} (${pl.tracks.length} lagu)`, url }); return; }
    catch (e) { if (e && e.name === 'AbortError') return; }
  }
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) await navigator.clipboard.writeText(url);
    else {
      const ta = document.createElement('textarea');
      ta.value = url; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove();
    }
    toast('Tautan playlist disalin');
  } catch { toast(url); }
}

function viewSharedPlaylist(view, encoded) {
  let data = null;
  try { data = JSON.parse(b64UrlDecode(encoded)); } catch {}
  if (!data || !Array.isArray(data.t) || !data.t.length) {
    view.innerHTML = emptyHTML('Tautan playlist tidak valid', 'Pastikan tautan dibagikan lengkap dari Bre Music.', { label: 'Home', go: '#/home', ic: 'i-home' });
    bindEmptyCtas(view);
    return;
  }
  const tracks = data.t.map(([videoId, title, artist]) => ({
    videoId,
    title: title || 'Song',
    artist: artist || '',
    thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
  }));
  const name = String(data.n || 'Shared Playlist');
  const head = detailHeadHTML({
    kicker: 'Shared Playlist',
    title: name,
    subtitle: `${tracks.length} lagu · Dibagikan via Bre Music`,
    cover: tracks[0].thumbnail,
    gradient: 'playlist',
    actions:
      `<button class="pill-btn primary play-main" id="shpl-play">${icon('i-play')}<span>Putar</span></button>` +
      `<button class="pill-btn" id="shpl-save">${icon('i-plus')}<span>Simpan ke Playlist</span></button>`,
  });
  view.innerHTML = head + trackHeadHTML() + `<div class="track-list">${tracks.map((s, i) => trackRowHTML({ ...s, subtitle: s.artist, tn: i + 1 })).join('')}</div>`;
  bindItems(view);
  $('#shpl-play').addEventListener('click', () => playSong(tracks[0], [...tracks], 0, name));
  $('#shpl-save').addEventListener('click', () => {
    const pl = Library.createPlaylist(name);
    tracks.forEach((tr) => Library.addToPlaylist(pl.id, tr));
    toast(`Playlist "${name}" disimpan`);
    go(`#/localpl/${pl.id}`);
  });
}

const EQ_PRESETS = [
  ['flat', 'Flat'],
  ['bass', 'Bass Boost'],
  ['pop', 'Pop'],
  ['rock', 'Rock'],
  ['jazz', 'Jazz'],
  ['vocal', 'Vocal'],
  ['electronic', 'Electronic'],
];

function applyEqualizer() {
  const preset = store.get('eq_preset', 'flat') || 'flat';
  const bass = Number(store.get('eq_bass', 0)) || 0;
  if (window.BreAndroid) {
    try {
      if (typeof window.BreAndroid.setEqPreset === 'function') window.BreAndroid.setEqPreset(preset);
      if (typeof window.BreAndroid.setBassBoost === 'function') window.BreAndroid.setBassBoost(Math.round(bass * 10));
    } catch {}
  }
}

function openEqualizerModal() {
  const modal = $('#modal');
  const body = $('#modal-body');
  const actions = $('.modal-actions');
  if (actions) actions.classList.remove('hidden');
  $('#modal-title').textContent = 'Equalizer & Bass Boost';
  const curPreset = store.get('eq_preset', 'flat') || 'flat';
  const curBass = Number(store.get('eq_bass', 0)) || 0;
  const isNative = !!(window.BreAndroid && typeof window.BreAndroid.setEqPreset === 'function');
  body.innerHTML = `
    <div class="eq-presets">
      ${EQ_PRESETS.map(([id, label]) => `<button type="button" class="chip${curPreset === id ? ' active' : ''}" data-eq="${id}">${label}</button>`).join('')}
    </div>
    <label class="pl-form-label" for="eq-bass-range">Bass Boost (<span id="eq-bass-val">${curBass}%</span>)</label>
    <div class="eq-slider-row">
      <input id="eq-bass-range" type="range" min="0" max="100" value="${curBass}" />
    </div>
    <div class="eq-note">${isNative ? 'Equalizer hardware Android aktif secara real-time.' : 'Pengaturan disimpan. Efek Equalizer hardware penuh aktif otomatis saat memakai aplikasi Android APK Bre Music.'}</div>
  `;
  $$('[data-eq]', body).forEach((btn) => btn.addEventListener('click', () => {
    const p = btn.dataset.eq;
    store.set('eq_preset', p);
    $$('[data-eq]', body).forEach((b) => b.classList.toggle('active', b === btn));
    applyEqualizer();
    syncNpMore();
    toast(`Equalizer: ${btn.textContent}`);
  }));
  const slider = $('#eq-bass-range', body);
  const valEl = $('#eq-bass-val', body);
  slider.addEventListener('input', () => {
    const v = Number(slider.value) || 0;
    valEl.textContent = `${v}%`;
    store.set('eq_bass', v);
    applyEqualizer();
    syncNpMore();
  });
  modal.classList.remove('hidden');
}

/* ---- Mobile Gestures: Swipe album cover (Next/Prev), Swipe down Now Playing, Pull-to-Refresh ---- */
function initMobileGestures() {
  // 0. Prevent accidental 2-finger pinch zoom-in / zoom-out across the entire app
  document.addEventListener('touchstart', (e) => {
    if (e.touches.length > 1) e.preventDefault();
  }, { passive: false });
  document.addEventListener('touchmove', (e) => {
    if (e.touches.length > 1) e.preventDefault();
  }, { passive: false });
  document.addEventListener('gesturestart', (e) => e.preventDefault());
  document.addEventListener('gesturechange', (e) => e.preventDefault());

  // 1. Swipe Left / Right on Now Playing album cover -> Next / Previous track
  const artWrap = $('.np-art-wrap');
  if (artWrap) {
    let sx = 0, sy = 0, tracking = false;
    artWrap.addEventListener('touchstart', (e) => {
      if (e.touches.length !== 1) return;
      sx = e.touches[0].clientX;
      sy = e.touches[0].clientY;
      tracking = true;
      artWrap.style.transition = 'none';
    }, { passive: true });
    artWrap.addEventListener('touchmove', (e) => {
      if (!tracking || e.touches.length !== 1) return;
      const dx = e.touches[0].clientX - sx;
      const dy = e.touches[0].clientY - sy;
      if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 10) {
        artWrap.style.transform = `translateX(${dx * 0.45}px)`;
        artWrap.style.opacity = String(Math.max(0.55, 1 - Math.abs(dx) / 360));
      }
    }, { passive: true });
    artWrap.addEventListener('touchend', (e) => {
      if (!tracking) return;
      tracking = false;
      const t0 = e.changedTouches[0];
      const dx = t0.clientX - sx;
      const dy = t0.clientY - sy;
      artWrap.style.transition = '';
      artWrap.style.transform = '';
      artWrap.style.opacity = '';
      if (Math.abs(dx) > 65 && Math.abs(dx) > Math.abs(dy) * 1.3) {
        if (dx < 0) nextTrack(false);
        else prevTrack();
      }
    }, { passive: true });
  }

  // 2. Swipe Down on Now Playing topbar/handle -> close Now Playing
  const np = $('#nowplaying');
  if (np) {
    let sy = 0, sx = 0, dragging = false;
    np.addEventListener('touchstart', (e) => {
      if (window.innerWidth > 860 || e.touches.length !== 1) return;
      const target = e.target;
      if (target && (target.closest('input') || target.closest('#lyrics-container') || target.closest('#queue-list') || target.closest('#related-list'))) return;
      sx = e.touches[0].clientX;
      sy = e.touches[0].clientY;
      dragging = true;
    }, { passive: true });
    np.addEventListener('touchmove', (e) => {
      if (!dragging || e.touches.length !== 1) return;
      const dy = e.touches[0].clientY - sy;
      const dx = e.touches[0].clientX - sx;
      if (dy > 18 && dy > Math.abs(dx) * 1.3) {
        np.style.transition = 'none';
        np.style.transform = `translateY(${Math.min(dy * 0.75, 240)}px)`;
      }
    }, { passive: true });
    np.addEventListener('touchend', (e) => {
      if (!dragging) return;
      dragging = false;
      const dy = e.changedTouches[0].clientY - sy;
      const dx = e.changedTouches[0].clientX - sx;
      np.style.transition = '';
      np.style.transform = '';
      if (dy > 95 && dy > Math.abs(dx) * 1.3) closeNowPlaying();
    }, { passive: true });
  }

  // 3. Pull-to-Refresh on #main (when scrolled at top)
  const main = $('#main');
  const ptr = $('#ptr-indicator');
  if (main && ptr) {
    let sy = 0, pulling = false, pullDist = 0;
    main.addEventListener('touchstart', (e) => {
      if (window.innerWidth > 860 || e.touches.length !== 1 || main.scrollTop > 2) return;
      sy = e.touches[0].clientY;
      pulling = true;
      pullDist = 0;
    }, { passive: true });
    main.addEventListener('touchmove', (e) => {
      if (!pulling || e.touches.length !== 1) return;
      if (main.scrollTop > 2) { pulling = false; return; }
      const dy = e.touches[0].clientY - sy;
      if (dy > 16) {
        pullDist = Math.min(64, (dy - 16) * 0.5);
        ptr.style.height = `${pullDist}px`;
        ptr.classList.add('show');
      }
    }, { passive: true });
    main.addEventListener('touchend', () => {
      if (!pulling) return;
      pulling = false;
      if (pullDist >= 42) {
        ptr.classList.add('spin');
        ptr.style.height = '38px';
        Promise.resolve(route()).finally(() => {
          setTimeout(() => {
            ptr.classList.remove('spin', 'show');
            ptr.style.height = '0px';
          }, 350);
        });
      } else {
        ptr.classList.remove('show');
        ptr.style.height = '0px';
      }
    }, { passive: true });
  }
}

/* ---- PWA Install prompt (zero Play Protect popup option) ---- */
let _deferredInstallPrompt = null;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  _deferredInstallPrompt = e;
  const b1 = $('#pwa-install-btn');
  const b2 = $('#home-install-btn');
  if (b1) b1.classList.remove('hidden');
  if (b2) b2.classList.remove('hidden');
});
window.addEventListener('appinstalled', () => {
  _deferredInstallPrompt = null;
  const b1 = $('#pwa-install-btn');
  const b2 = $('#home-install-btn');
  if (b1) b1.classList.add('hidden');
  if (b2) b2.classList.add('hidden');
  toast('Bre Music berhasil dipasang!');
});
async function triggerPwaInstall() {
  if (!_deferredInstallPrompt) return;
  _deferredInstallPrompt.prompt();
  try { await _deferredInstallPrompt.userChoice; } catch {}
  _deferredInstallPrompt = null;
  const b1 = $('#pwa-install-btn');
  const b2 = $('#home-install-btn');
  if (b1) b1.classList.add('hidden');
  if (b2) b2.classList.add('hidden');
}

/* ================= Lyrics Offset, Lyrics Card, Bre Wrapped, Crossfade, A-B Loop, Driving Mode, Visualizer & ID3 ================= */
function getLyricsOffset(vid = Player.current && Player.current.videoId) {
  if (!vid) return 0;
  const map = store.get('lrc_off', {}) || {};
  return Number(map[vid]) || 0;
}
function setLyricsOffset(delta, reset = false) {
  const vid = Player.current && Player.current.videoId;
  if (!vid) return;
  const map = store.get('lrc_off', {}) || {};
  const next = reset ? 0 : Math.max(-15, Math.min(15, Math.round(((Number(map[vid]) || 0) + delta) * 10) / 10));
  if (next === 0) delete map[vid];
  else {
    map[vid] = next;
    const keys = Object.keys(map);
    if (keys.length > 200) delete map[keys[0]];
  }
  store.set('lrc_off', map);
  syncLyricsOffsetUI();
  lastLyricIdx = -2;
  toast(`Timing lirik: ${next >= 0 ? '+' : ''}${next.toFixed(1)}s`);
}
function syncLyricsOffsetUI() {
  const wrap = $('#lyrics-offset-wrap');
  const valEl = $('#lrc-off-val');
  if (!wrap || !valEl) return;
  const hasSynced = !!(Player.lyrics && Player.lyrics.lines && Player.lyrics.lines.length);
  wrap.classList.toggle('hidden', !hasSynced);
  const off = getLyricsOffset();
  valEl.textContent = `${off > 0 ? '+' : ''}${off.toFixed(1)}s`;
  valEl.classList.toggle('changed', off !== 0);
}

/* ---- Crossfade & A-B Loop ---- */
const CROSSFADE_STEPS = [0, 3, 5, 8, 10];
function cycleCrossfade() {
  const cur = Number(store.get('crossfade', 0)) || 0;
  const i = CROSSFADE_STEPS.indexOf(cur);
  const next = CROSSFADE_STEPS[(i + 1) % CROSSFADE_STEPS.length];
  store.set('crossfade', next);
  if (next === 0) applyVolumeUI();
  syncNpMore();
  toast(next ? `Crossfade: ${next} detik` : 'Crossfade: Off');
}
function syncAbLoopPill() {
  const pill = $('#np-ab-pill');
  if (!pill) return;
  const ab = Player.abLoop || { a: null, b: null };
  if (ab.a === null && ab.b === null) { pill.classList.add('hidden'); return; }
  pill.classList.remove('hidden');
  pill.textContent = ab.b !== null
    ? `A–B Loop: ${fmtTime(ab.a)} → ${fmtTime(ab.b)}  ×`
    : `Loop A: ${fmtTime(ab.a)} (Ketuk untuk atur B)`;
}
function openAbLoopModal() {
  const modal = $('#modal');
  const body = $('#modal-body');
  const actions = $('.modal-actions');
  if (actions) actions.classList.remove('hidden');
  $('#modal-title').textContent = 'A–B Loop';
  if (!Player.abLoop) Player.abLoop = { a: null, b: null };
  const ab = Player.abLoop;
  const cur = activeCurrentTime();
  body.innerHTML = `
    <div class="pl-form-hint" style="margin-bottom:12px">Ulangi bagian lagu tertentu secara terus-menerus (posisi saat ini: <b>${fmtTime(cur)}</b>).</div>
    <div class="share-card-actions">
      <button type="button" class="pill-btn primary" id="ab-set-a">Set Titik A (${ab.a !== null ? fmtTime(ab.a) : fmtTime(cur)})</button>
      <button type="button" class="pill-btn primary" id="ab-set-b">Set Titik B (${ab.b !== null ? fmtTime(ab.b) : fmtTime(cur)})</button>
      <button type="button" class="pill-btn" id="ab-clear">Reset Loop</button>
    </div>`;
  $('#ab-set-a', body).addEventListener('click', () => {
    const tNow = activeCurrentTime();
    Player.abLoop = { a: tNow, b: Player.abLoop.b !== null && Player.abLoop.b > tNow + 1 ? Player.abLoop.b : null };
    syncAbLoopPill(); syncNpMore();
    toast(`Titik A diatur ke ${fmtTime(tNow)}`);
    closeModal();
  });
  $('#ab-set-b', body).addEventListener('click', () => {
    const tNow = activeCurrentTime();
    const aVal = Player.abLoop.a !== null ? Player.abLoop.a : 0;
    if (tNow <= aVal + 1) { toast('Titik B harus lebih besar dari Titik A'); return; }
    Player.abLoop = { a: aVal, b: tNow };
    syncAbLoopPill(); syncNpMore();
    toast(`Loop aktif: ${fmtTime(aVal)} → ${fmtTime(tNow)}`);
    closeModal();
  });
  $('#ab-clear', body).addEventListener('click', () => {
    Player.abLoop = { a: null, b: null };
    syncAbLoopPill(); syncNpMore();
    toast('A–B Loop dimatikan');
    closeModal();
  });
  modal.classList.remove('hidden');
}

/* ---- Driving Mode ---- */
let _driveWakeLock = null;
function syncDrivingMode() {
  const dm = $('#driving-mode');
  if (!dm || dm.classList.contains('hidden')) return;
  const s = Player.current;
  $('#dm-title').textContent = s ? (displayTitle(s.title) || s.title) : '—';
  $('#dm-artist').textContent = s ? (s.artist || s.subtitle || '') : '—';
  $('#dm-play').innerHTML = icon(activeIsPlaying() ? 'i-pause' : 'i-play');
  const liked = !!(s && Library.isFav(s.videoId));
  $('#dm-like').innerHTML = icon(liked ? 'i-heart-f' : 'i-heart-o') + `<span>${liked ? 'Favorited' : t('favorite')}</span>`;
}
async function openDrivingMode() {
  const dm = $('#driving-mode');
  if (!dm) return;
  dm.classList.remove('hidden');
  syncDrivingMode();
  try {
    if (navigator.wakeLock && navigator.wakeLock.request) {
      _driveWakeLock = await navigator.wakeLock.request('screen');
    }
  } catch {}
}
function closeDrivingMode() {
  const dm = $('#driving-mode');
  if (dm) dm.classList.add('hidden');
  if (_driveWakeLock) {
    try { _driveWakeLock.release(); } catch {}
    _driveWakeLock = null;
  }
}

/* ---- Audio Visualizer (Real-time FFT for Offline + Cover-accent Harmonic Wave for Stream) ---- */
let _audioCtx = null, _analyser = null, _analyserData = null, _vizRaf = 0;
function ensureOfflineAnalyser() {
  const a = localAudio();
  if (!a || _analyser) return;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    _audioCtx = new AC();
    const src = _audioCtx.createMediaElementSource(a);
    _analyser = _audioCtx.createAnalyser();
    _analyser.fftSize = 64;
    _analyserData = new Uint8Array(_analyser.frequencyBinCount);
    src.connect(_analyser);
    _analyser.connect(_audioCtx.destination);
  } catch {}
}
function toggleVisualizer() {
  const next = !(store.get('viz', true) !== false);
  store.set('viz', next);
  syncVisualizerState();
  toast(next ? 'Visualizer aktif' : 'Visualizer mati');
}
function syncVisualizerState() {
  const cv = $('#np-viz');
  const on = store.get('viz', true) !== false;
  if (cv) cv.classList.toggle('hidden', !on);
  if (on) startVisualizerLoop();
  else if (_vizRaf) { cancelAnimationFrame(_vizRaf); _vizRaf = 0; }
}
function startVisualizerLoop() {
  if (_vizRaf) return;
  const cv = $('#np-viz');
  if (!cv) return;
  const ctx = cv.getContext('2d');
  const bars = 28;
  const heights = new Float32Array(bars);
  let phase = 0;
  const draw = () => {
    _vizRaf = 0;
    const on = store.get('viz', true) !== false;
    if (!on) return;
    const np = $('#nowplaying');
    const visible = !document.hidden && np && !np.classList.contains('hidden') && $('#np-player').classList.contains('active');
    if (visible) {
      const w = cv.width, h = cv.height;
      ctx.clearRect(0, 0, w, h);
      const playing = activeIsPlaying();
      const rgb = getComputedStyle(document.documentElement).getPropertyValue('--player-accent').trim() || '30, 215, 96';
      if (playing && isOfflineSong() && _analyser && _analyserData) {
        if (_audioCtx && _audioCtx.state === 'suspended') _audioCtx.resume().catch(() => {});
        _analyser.getByteFrequencyData(_analyserData);
        for (let i = 0; i < bars; i++) {
          const v = (_analyserData[i % _analyserData.length] || 0) / 255;
          heights[i] = heights[i] * 0.65 + v * 0.35;
        }
      } else {
        phase += playing ? 0.14 : 0.02;
        for (let i = 0; i < bars; i++) {
          const target = playing
            ? 0.22 + 0.55 * Math.abs(Math.sin(phase + i * 0.42) * Math.cos(phase * 0.63 - i * 0.19))
            : 0.06;
          heights[i] = heights[i] * 0.78 + target * 0.22;
        }
      }
      const gap = 3;
      const bw = (w - gap * (bars + 1)) / bars;
      const grad = ctx.createLinearGradient(0, h, 0, 0);
      grad.addColorStop(0, `rgba(${rgb}, 0.92)`);
      grad.addColorStop(1, 'rgba(255, 255, 255, 0.92)');
      ctx.fillStyle = grad;
      for (let i = 0; i < bars; i++) {
        const bh = Math.max(3, heights[i] * (h - 6));
        const x = gap + i * (bw + gap);
        ctx.fillRect(x, h - bh - 2, bw, bh);
      }
    }
    _vizRaf = requestAnimationFrame(draw);
  };
  _vizRaf = requestAnimationFrame(draw);
}

/* ---- Shareable Canvas Helper (Download PNG or Native Share) ---- */
function loadImageSafe(src) {
  return new Promise((resolve) => {
    if (!src) return resolve(null);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src.startsWith('http') ? `/api/thumb?url=${encodeURIComponent(src)}` : src;
  });
}
function canvasRoundRect(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}
function wrapCardText(ctx, textStr, maxWidth) {
  const words = String(textStr || '').split(/\s+/);
  const out = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      out.push(line);
      line = w;
    } else line = test;
  }
  if (line) out.push(line);
  return out;
}
function downloadCanvasPng(canvas, filename) {
  const dataUrl = canvas.toDataURL('image/png');
  if (window.BreAndroid && typeof window.BreAndroid.saveBase64File === 'function') {
    const b64 = dataUrl.split(',')[1] || '';
    if (b64) { window.BreAndroid.saveBase64File(b64, filename, 'image/png'); return; }
  }
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  toast(`Gambar disimpan: ${filename}`);
}
async function shareCanvasPng(canvas, filename, titleText) {
  try {
    const blob = await new Promise((res) => canvas.toBlob(res, 'image/png'));
    const file = new File([blob], filename, { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ title: titleText, files: [file] });
      return;
    }
  } catch (e) { if (e && e.name === 'AbortError') return; }
  downloadCanvasPng(canvas, filename);
}

/* ---- Share Lyrics Card (Spotify-style Quote PNG) ---- */
function openLyricsCardModal() {
  const L = Player.lyrics;
  const s = Player.current;
  if (!s || (!L.lines.length && !L.plain)) { toast('Belum ada lirik untuk dibagikan'); return; }
  const allLines = L.lines.length
    ? L.lines.map((l, i) => ({
        orig: l.text || '',
        tr: (Player.lyricsLang && L.translatedLang === Player.lyricsLang && L.translatedLines && L.translatedLines[i]) || '',
      })).filter((x) => x.orig.trim())
    : String(L.plain || '').split('\n').map((orig, i) => ({
        orig: orig.trim(),
        tr: (Player.lyricsLang && L.translatedLang === Player.lyricsLang && Array.isArray(L.translatedPlain) && L.translatedPlain[i]) || '',
      })).filter((x) => x.orig);

  if (!allLines.length) { toast('Belum ada baris lirik'); return; }
  const startIdx = Math.max(0, Math.min(allLines.length - 1, lastLyricIdx >= 0 ? lastLyricIdx : 0));
  const selected = new Set([startIdx, Math.min(allLines.length - 1, startIdx + 1), Math.min(allLines.length - 1, startIdx + 2)]);

  const modal = $('#modal');
  const body = $('#modal-body');
  const actions = $('.modal-actions');
  if (actions) actions.classList.remove('hidden');
  $('#modal-title').textContent = 'Share Lyrics Card';

  body.innerHTML = `
    <canvas id="lrc-card-cv" class="share-card-preview" width="1080" height="1350"></canvas>
    <div class="pl-form-hint" style="margin-bottom:8px">Pilih 1–5 baris lirik:</div>
    <div class="card-picker-list" id="lrc-pick-list">
      ${allLines.map((x, i) => `<button type="button" class="card-line-pick${selected.has(i) ? ' sel' : ''}" data-li="${i}">${esc(x.orig)}</button>`).join('')}
    </div>
    <div class="share-card-actions">
      <button type="button" class="pill-btn primary" id="lrc-card-dl">${icon('i-download')}<span>Unduh PNG</span></button>
      <button type="button" class="pill-btn" id="lrc-card-share">${icon('i-share')}<span>Bagikan</span></button>
    </div>`;

  const cv = $('#lrc-card-cv', body);
  let coverImg = null, logoImg = null;

  const drawCard = () => {
    const ctx = cv.getContext('2d');
    const W = cv.width, H = cv.height;
    const rgb = getComputedStyle(document.documentElement).getPropertyValue('--player-accent').trim() || '29, 185, 84';
    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, `rgb(${rgb})`);
    g.addColorStop(0.55, '#111914');
    g.addColorStop(1, '#070709');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    // Subtle dark overlay for legibility
    ctx.fillStyle = 'rgba(0,0,0,0.34)';
    ctx.fillRect(0, 0, W, H);

    // Header: cover + title + artist
    if (coverImg) {
      ctx.save();
      canvasRoundRect(ctx, 76, 86, 136, 136, 22);
      ctx.clip();
      ctx.drawImage(coverImg, 76, 86, 136, 136);
      ctx.restore();
    }
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 40px Figtree, sans-serif';
    const titleLines = wrapCardText(ctx, displayTitle(s.title) || s.title, W - 310).slice(0, 2);
    titleLines.forEach((ln, i) => ctx.fillText(ln, 238, 144 + i * 48));
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = '600 30px Figtree, sans-serif';
    ctx.fillText(String(s.artist || s.subtitle || '').slice(0, 38), 238, 144 + titleLines.length * 48 + 6);

    // Selected lyrics
    const picked = [...selected].sort((a, b) => a - b).map((i) => allLines[i]).filter(Boolean);
    let y = 340;
    for (const item of picked) {
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 54px Figtree, sans-serif';
      for (const ln of wrapCardText(ctx, item.orig, W - 152)) {
        if (y > H - 220) break;
        ctx.fillText(ln, 76, y);
        y += 68;
      }
      if (item.tr && item.tr.toLowerCase() !== item.orig.toLowerCase() && y < H - 200) {
        ctx.fillStyle = '#22f072';
        ctx.font = '600 34px Figtree, sans-serif';
        for (const ln of wrapCardText(ctx, item.tr, W - 152)) {
          if (y > H - 190) break;
          ctx.fillText(ln, 76, y);
          y += 46;
        }
      }
      y += 28;
    }

    // Footer brand
    if (logoImg) {
      ctx.save();
      canvasRoundRect(ctx, 76, H - 144, 68, 68, 16);
      ctx.clip();
      ctx.drawImage(logoImg, 76, H - 144, 68, 68);
      ctx.restore();
    }
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 34px Figtree, sans-serif';
    ctx.fillText('Bre Music', 162, H - 106);
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.font = '600 24px Figtree, sans-serif';
    ctx.fillText('bre-music.vercel.app', 162, H - 72);
  };

  Promise.all([loadImageSafe(s.thumbnail), loadImageSafe('/logo-mark.png')]).then(([cImg, lImg]) => {
    coverImg = cImg; logoImg = lImg;
    drawCard();
  });
  drawCard();

  $$('.card-line-pick', body).forEach((btn) => btn.addEventListener('click', () => {
    const idx = Number(btn.dataset.li);
    if (selected.has(idx)) {
      if (selected.size <= 1) return;
      selected.delete(idx);
    } else {
      if (selected.size >= 5) { toast('Maksimal 5 baris lirik'); return; }
      selected.add(idx);
    }
    btn.classList.toggle('sel', selected.has(idx));
    drawCard();
  }));
  const fname = `bre-music-lyrics-${Date.now()}.png`;
  $('#lrc-card-dl', body).addEventListener('click', () => downloadCanvasPng(cv, fname));
  $('#lrc-card-share', body).addEventListener('click', () => shareCanvasPng(cv, fname, `${s.title} — Bre Music`));
  modal.classList.remove('hidden');
}

/* ---- Bre Wrapped (Shareable Listening Stats Card) ---- */
function openWrappedModal(statsData) {
  const modal = $('#modal');
  const body = $('#modal-body');
  const actions = $('.modal-actions');
  if (actions) actions.classList.remove('hidden');
  $('#modal-title').textContent = 'Bre Wrapped';
  body.innerHTML = `
    <canvas id="wrap-cv" class="share-card-preview" width="1080" height="1350"></canvas>
    <div class="share-card-actions">
      <button type="button" class="pill-btn primary" id="wrap-dl">${icon('i-download')}<span>Unduh PNG</span></button>
      <button type="button" class="pill-btn" id="wrap-share">${icon('i-share')}<span>Bagikan</span></button>
    </div>`;
  const cv = $('#wrap-cv', body);
  const draw = (logoImg) => {
    const ctx = cv.getContext('2d');
    const W = cv.width, H = cv.height;
    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, '#1db954');
    g.addColorStop(0.32, '#0b2214');
    g.addColorStop(1, '#060608');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 72px Figtree, sans-serif';
    ctx.fillText('Bre Wrapped', 76, 146);
    ctx.fillStyle = 'rgba(255,255,255,0.78)';
    ctx.font = '700 32px Figtree, sans-serif';
    ctx.fillText(`${statsData.totalPlays} putar  ·  ${statsData.totalMin} menit  ·  ${statsData.uniqueCount} lagu`, 76, 206);

    // Top 5 Artists
    ctx.fillStyle = '#22f072';
    ctx.font = '800 30px Figtree, sans-serif';
    ctx.fillText('TOP ARTIS', 76, 300);
    statsData.topArtists.slice(0, 5).forEach(([name, count], i) => {
      const y = 360 + i * 66;
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.font = '800 34px Figtree, sans-serif';
      ctx.fillText(`#${i + 1}`, 76, y);
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 38px Figtree, sans-serif';
      ctx.fillText(String(name).slice(0, 26), 146, y);
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.font = '600 28px Figtree, sans-serif';
      ctx.fillText(`${count}×`, W - 150, y);
    });

    // Top 5 Songs
    ctx.fillStyle = '#22f072';
    ctx.font = '800 30px Figtree, sans-serif';
    ctx.fillText('LAGU TERBANYAK DIPUTAR', 76, 745);
    statsData.topSongs.slice(0, 5).forEach((r, i) => {
      const y = 805 + i * 82;
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.font = '800 34px Figtree, sans-serif';
      ctx.fillText(`#${i + 1}`, 76, y);
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 34px Figtree, sans-serif';
      ctx.fillText(String(displayTitle(r.title) || r.title).slice(0, 30), 146, y);
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.font = '600 24px Figtree, sans-serif';
      ctx.fillText(`${String(r.artist || '').slice(0, 28)} · ${r.plays}×`, 146, y + 32);
    });

    if (logoImg) {
      ctx.save();
      canvasRoundRect(ctx, 76, H - 144, 68, 68, 16);
      ctx.clip();
      ctx.drawImage(logoImg, 76, H - 144, 68, 68);
      ctx.restore();
    }
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 34px Figtree, sans-serif';
    ctx.fillText('Bre Music', 162, H - 106);
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.font = '600 24px Figtree, sans-serif';
    ctx.fillText('bre-music.vercel.app', 162, H - 72);
  };
  loadImageSafe('/logo-mark.png').then(draw);
  draw(null);
  const fname = `bre-wrapped-${new Date().toISOString().slice(0, 10)}.png`;
  $('#wrap-dl', body).addEventListener('click', () => downloadCanvasPng(cv, fname));
  $('#wrap-share', body).addEventListener('click', () => shareCanvasPng(cv, fname, 'Bre Wrapped — Bre Music'));
  modal.classList.remove('hidden');
}

/* ---- Pure JS ID3v2 Tag + Embedded Cover Art Reader (Offline MP3) ---- */
function decodeId3Text(bytes, enc) {
  if (!bytes || !bytes.length) return '';
  try {
    if (enc === 1 || enc === 2) {
      const hasBom = bytes.length >= 2 && ((bytes[0] === 0xFF && bytes[1] === 0xFE) || (bytes[0] === 0xFE && bytes[1] === 0xFF));
      const le = hasBom ? bytes[0] === 0xFF : (enc === 1);
      const start = hasBom ? 2 : 0;
      return new TextDecoder(le ? 'utf-16le' : 'utf-16be').decode(bytes.subarray(start)).replace(/\0+$/, '').trim();
    }
    if (enc === 3) return new TextDecoder('utf-8').decode(bytes).replace(/\0+$/, '').trim();
    return new TextDecoder('iso-8859-1').decode(bytes).replace(/\0+$/, '').trim();
  } catch { return ''; }
}
async function compressCoverBlob(blob) {
  return new Promise((resolve) => {
    const u = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      try {
        const size = 300;
        const cv = document.createElement('canvas');
        cv.width = size; cv.height = size;
        const ctx = cv.getContext('2d');
        const m = Math.min(img.width, img.height);
        ctx.drawImage(img, (img.width - m) / 2, (img.height - m) / 2, m, m, 0, 0, size, size);
        resolve(cv.toDataURL('image/jpeg', 0.82));
      } catch { resolve(''); }
      finally { URL.revokeObjectURL(u); }
    };
    img.onerror = () => { URL.revokeObjectURL(u); resolve(''); };
    img.src = u;
  });
}
async function parseID3Metadata(buf) {
  const out = { title: '', artist: '', album: '', cover: '' };
  const view = new DataView(buf);
  const u8 = new Uint8Array(buf);
  if (u8.length < 10 || u8[0] !== 0x49 || u8[1] !== 0x44 || u8[2] !== 0x33) return out; // 'ID3'
  const ver = u8[3];
  const tagSize = ((u8[6] & 0x7F) << 21) | ((u8[7] & 0x7F) << 14) | ((u8[8] & 0x7F) << 7) | (u8[9] & 0x7F);
  const limit = Math.min(u8.length, 10 + tagSize);
  let pos = 10;
  // Skip extended header if flag bit 6 set
  if ((u8[5] & 0x40) && pos + 4 <= limit) {
    const extSz = ver === 4
      ? ((u8[pos] & 0x7F) << 21) | ((u8[pos + 1] & 0x7F) << 14) | ((u8[pos + 2] & 0x7F) << 7) | (u8[pos + 3] & 0x7F)
      : view.getUint32(pos);
    pos += (ver === 4 ? extSz : extSz + 4);
  }
  while (pos + (ver === 2 ? 6 : 10) <= limit) {
    if (u8[pos] === 0) break;
    let id = '', fSize = 0, hdr = 10;
    if (ver === 2) {
      hdr = 6;
      id = String.fromCharCode(u8[pos], u8[pos + 1], u8[pos + 2]);
      fSize = (u8[pos + 3] << 16) | (u8[pos + 4] << 8) | u8[pos + 5];
    } else {
      id = String.fromCharCode(u8[pos], u8[pos + 1], u8[pos + 2], u8[pos + 3]);
      fSize = ver === 4
        ? ((u8[pos + 4] & 0x7F) << 21) | ((u8[pos + 5] & 0x7F) << 14) | ((u8[pos + 6] & 0x7F) << 7) | (u8[pos + 7] & 0x7F)
        : view.getUint32(pos + 4);
    }
    if (fSize <= 0 || pos + hdr + fSize > limit) break;
    const data = u8.subarray(pos + hdr, pos + hdr + fSize);
    if (id === 'TIT2' || id === 'TT2') out.title = decodeId3Text(data.subarray(1), data[0]);
    else if (id === 'TPE1' || id === 'TP1') out.artist = decodeId3Text(data.subarray(1), data[0]);
    else if (id === 'TALB' || id === 'TAL') out.album = decodeId3Text(data.subarray(1), data[0]);
    else if ((id === 'APIC' || id === 'PIC') && !out.cover && data.length > 16) {
      const enc = data[0];
      let p = 1;
      let mime = 'image/jpeg';
      if (id === 'PIC') {
        const fmt = String.fromCharCode(data[1], data[2], data[3]).toLowerCase();
        mime = fmt === 'png' ? 'image/png' : 'image/jpeg';
        p = 4;
      } else {
        let endM = p;
        while (endM < data.length && data[endM] !== 0) endM++;
        mime = new TextDecoder('iso-8859-1').decode(data.subarray(p, endM)) || 'image/jpeg';
        p = endM + 1;
      }
      p += 1; // picture type byte
      // Skip null-terminated description
      if (enc === 1 || enc === 2) {
        while (p + 1 < data.length && !(data[p] === 0 && data[p + 1] === 0)) p += 2;
        p += 2;
      } else {
        while (p < data.length && data[p] !== 0) p++;
        p += 1;
      }
      if (p < data.length) {
        out.cover = await compressCoverBlob(new Blob([data.subarray(p)], { type: mime }));
      }
    }
    pos += hdr + fSize;
  }
  return out;
}

/* ---- local offline <audio> events ---- */
(() => {
  const a = localAudio();
  if (!a) return;
  a.addEventListener('ended', () => { if (isOfflineSong()) nextTrack(true); });
  a.addEventListener('play', () => { if (isOfflineSong()) { document.body.classList.remove('paused'); renderPlayButtons(); } });
  a.addEventListener('pause', () => { if (isOfflineSong()) { document.body.classList.add('paused'); renderPlayButtons(); } });
})();

/* boot */
(() => {
  const splash = $('#splash');
  if (!splash) return;
  const hide = () => {
    if (splash.classList.contains('gone')) return;
    splash.classList.add('gone');
    setTimeout(() => splash.remove(), 700);
  };
  window.addEventListener('load', () => setTimeout(hide, 1500));
  setTimeout(hide, 2800);
})();
applyStaticI18n();
renderNav();
renderSideQueue();
updateThemeIcon();
applyEqualizer();
syncVisualizerState();
initMobileGestures();
const pwaBtn = $('#pwa-install-btn');
if (pwaBtn) pwaBtn.addEventListener('click', triggerPwaInstall);
const lrcMinus = $('#lrc-off-minus');
if (lrcMinus) lrcMinus.addEventListener('click', () => setLyricsOffset(-0.5));
const lrcPlus = $('#lrc-off-plus');
if (lrcPlus) lrcPlus.addEventListener('click', () => setLyricsOffset(0.5));
const lrcVal = $('#lrc-off-val');
if (lrcVal) lrcVal.addEventListener('click', () => setLyricsOffset(0, true));
const lrcCardBtn = $('#lyrics-card-btn');
if (lrcCardBtn) lrcCardBtn.addEventListener('click', openLyricsCardModal);
const abPill = $('#np-ab-pill');
if (abPill) abPill.addEventListener('click', openAbLoopModal);
const dmClose = $('#dm-close');
if (dmClose) dmClose.addEventListener('click', closeDrivingMode);
const dmPrev = $('#dm-prev');
if (dmPrev) dmPrev.addEventListener('click', prevTrack);
const dmPlay = $('#dm-play');
if (dmPlay) dmPlay.addEventListener('click', togglePlay);
const dmNext = $('#dm-next');
if (dmNext) dmNext.addEventListener('click', () => nextTrack(false));
const dmLike = $('#dm-like');
if (dmLike) dmLike.addEventListener('click', () => Player.current && Library.toggleFav(Player.current));
$('#theme-toggle').addEventListener('click', toggleTheme);
$('#tb-search').addEventListener('click', openSearchWithFocus);
$('#np-sb').classList.toggle('on', Player.sbEnabled);
updateQualityButton();
syncNpMore();
bindFloatWidget(document);
enableDrag($('#float-widget'));
const savedVol = store.get('vol', 100);
$('#mini-volume').value = savedVol;
$('#np-volume').value = savedVol;
applyVolumeUI(); // reflect saved volume + mute state on the controls at boot
applyKaraoke(); // restore karaoke (big lyrics) preference
document.addEventListener('error', (e) => {
  const el = e.target;
  if (!el || el.tagName !== 'IMG') return;
  if (el.classList.contains('logo-img') || el.closest('#splash')) return;
  if (el.id === 'mini-art' || el.id === 'np-art' || el.id === 'fw-art') {
    if (el.src && !el.src.startsWith('data:')) el.src = COVER_PH;
    return;
  }
  if (el.dataset.fb) return;
  el.dataset.fb = '1';
  const ph = document.createElement('div');
  ph.className = 'art-ph';
  if (el.classList.contains('pl-pick-art')) ph.classList.add('pl-pick-ph');
  if (el.closest('.track')) ph.classList.add('art-ph-track');
  else if (el.closest('.sq-row')) ph.classList.add('art-ph-sq');
  else if (el.closest('.quick-card')) ph.classList.add('art-ph-quick');
  else if (el.closest('.sr-top')) ph.classList.add('art-ph-sr');
  else if (el.closest('.lib-row')) ph.classList.add('art-ph-lib');
  else if (el.closest('.sm-head')) ph.classList.add('art-ph-sm');
  else if (el.closest('.detail-head')) ph.classList.add('detail-ph');
  ph.innerHTML = icon('i-note');
  el.replaceWith(ph);
}, true);
window.addEventListener('pagehide', persistQueue);
document.addEventListener('visibilitychange', () => { if (document.hidden) persistQueue(); });
restoreQueue();
route();
