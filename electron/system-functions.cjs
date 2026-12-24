// Built-in functions of Windows and Android that a model can call by name instead of hunting for them on the screen:
// settings pages, keyboard shortcuts, phone keys and links. A model that had to click its way to the Bluetooth switch
// or to Ctrl+S got lost; a named function either works in one step or says plainly that it did not.
// Every entry is fixed here. Nothing a model writes is passed on as a command, key code or address of its own.

// Windows Settings pages (ms-settings: links, the same ones Windows itself uses).
const windowsSettings={
  wifi:['Wi-Fi','ms-settings:network-wifi'],
  jaringan:['Status jaringan','ms-settings:network-status'],
  bluetooth:['Bluetooth & perangkat','ms-settings:bluetooth'],
  mode_pesawat:['Mode pesawat','ms-settings:network-airplanemode'],
  hotspot:['Hotspot seluler','ms-settings:network-mobilehotspot'],
  vpn:['VPN','ms-settings:network-vpn'],
  layar:['Layar (kecerahan, resolusi)','ms-settings:display'],
  lampu_malam:['Lampu malam','ms-settings:nightlight'],
  suara:['Suara','ms-settings:sound'],
  notifikasi:['Notifikasi','ms-settings:notifications'],
  fokus:['Fokus / jangan ganggu','ms-settings:quiethours'],
  baterai:['Daya & baterai','ms-settings:batterysaver'],
  daya:['Daya & tidur','ms-settings:powersleep'],
  penyimpanan:['Penyimpanan','ms-settings:storagesense'],
  multitasking:['Multitasking','ms-settings:multitasking'],
  papan_klip:['Papan klip','ms-settings:clipboard'],
  proyeksi:['Proyeksi ke layar lain','ms-settings:project'],
  wallpaper:['Latar belakang / wallpaper','ms-settings:personalization-background'],
  warna:['Warna dan mode gelap','ms-settings:colors'],
  layar_kunci:['Layar kunci','ms-settings:lockscreen'],
  taskbar:['Taskbar','ms-settings:taskbar'],
  aplikasi:['Aplikasi terpasang','ms-settings:appsfeatures'],
  aplikasi_bawaan:['Aplikasi bawaan','ms-settings:defaultapps'],
  aplikasi_startup:['Aplikasi saat startup','ms-settings:startupapps'],
  akun:['Info akun','ms-settings:yourinfo'],
  masuk:['Opsi masuk (PIN, sidik jari)','ms-settings:signinoptions'],
  tanggal_waktu:['Tanggal & waktu','ms-settings:dateandtime'],
  bahasa:['Bahasa & wilayah','ms-settings:regionlanguage'],
  mengetik:['Mengetik & keyboard','ms-settings:typing'],
  mouse:['Mouse','ms-settings:mousetouchpad'],
  printer:['Printer & pemindai','ms-settings:printers'],
  game_mode:['Mode game','ms-settings:gaming-gamemode'],
  kamera_privasi:['Izin kamera','ms-settings:privacy-webcam'],
  mikrofon_privasi:['Izin mikrofon','ms-settings:privacy-microphone'],
  lokasi_privasi:['Izin lokasi','ms-settings:privacy-location'],
  aksesibilitas:['Aksesibilitas','ms-settings:easeofaccess'],
  pembaruan:['Windows Update','ms-settings:windowsupdate'],
  tentang:['Tentang perangkat ini','ms-settings:about'],
  pemecah_masalah:['Pemecah masalah','ms-settings:troubleshoot'],
}

// Keyboard shortcuts. 'app' shortcuts go to the window of the app the task is in, brought forward for that moment;
// 'sistem' ones go to Windows itself. ask: the person confirms first, because the step cannot be taken back easily.
const windowsShortcuts={
  salin:['Salin','ctrl+c','app'],
  tempel:['Tempel','ctrl+v','app'],
  potong:['Potong','ctrl+x','app'],
  batalkan:['Batalkan (undo)','ctrl+z','app'],
  ulangi:['Ulangi (redo)','ctrl+y','app'],
  pilih_semua:['Pilih semua','ctrl+a','app'],
  simpan:['Simpan','ctrl+s','app'],
  cari_di_halaman:['Cari di halaman/dokumen','ctrl+f','app'],
  tab_baru:['Tab baru','ctrl+t','app'],
  tutup_tab:['Tutup tab','ctrl+w','app',true],
  buka_lagi_tab:['Buka lagi tab yang tertutup','ctrl+shift+t','app'],
  tab_berikutnya:['Tab berikutnya','ctrl+tab','app'],
  tab_sebelumnya:['Tab sebelumnya','ctrl+shift+tab','app'],
  muat_ulang:['Muat ulang','f5','app'],
  jendela_baru:['Jendela baru','ctrl+n','app'],
  perbesar:['Perbesar tampilan','ctrl+plus','app'],
  perkecil:['Perkecil tampilan','ctrl+minus','app'],
  ukuran_normal:['Ukuran tampilan normal','ctrl+0','app'],
  layar_penuh:['Layar penuh','f11','app'],
  ganti_nama:['Ganti nama (file yang dipilih)','f2','app'],
  cetak:['Cetak','ctrl+p','app'],
  tebal:['Tebal','ctrl+b','app'],
  miring:['Miring','ctrl+i','app'],
  garis_bawah:['Garis bawah','ctrl+u','app'],
  tampilkan_desktop:['Tampilkan desktop','win+d','sistem'],
  file_explorer:['Buka File Explorer','win+e','sistem'],
  pengaturan:['Buka Pengaturan','win+i','sistem'],
  tangkap_layar:['Potong layar (Snipping)','win+shift+s','sistem'],
  emoji:['Panel emoji','win+period','sistem'],
  riwayat_papan_klip:['Riwayat papan klip','win+v','sistem'],
  tampilan_tugas:['Tampilan tugas (semua jendela)','win+tab','sistem'],
  pengaturan_cepat:['Pengaturan cepat (Wi-Fi, volume)','win+a','sistem'],
  notifikasi:['Pusat notifikasi','win+n','sistem'],
  cari_windows:['Cari di Windows','win+s','sistem'],
  kecilkan_semua:['Kecilkan semua jendela','win+m','sistem'],
  desktop_virtual_baru:['Desktop virtual baru','win+ctrl+d','sistem'],
  kunci_layar:['Kunci layar','win+l','sistem',true],
}

// Android Settings pages (public android.settings actions, opened with `am start -a`).
const androidSettings={
  utama:['Pengaturan','android.settings.SETTINGS'],
  wifi:['Wi-Fi','android.settings.WIFI_SETTINGS'],
  bluetooth:['Bluetooth','android.settings.BLUETOOTH_SETTINGS'],
  mode_pesawat:['Mode pesawat','android.settings.AIRPLANE_MODE_SETTINGS'],
  jaringan:['Jaringan & internet','android.settings.WIRELESS_SETTINGS'],
  data_seluler:['Data seluler','android.settings.DATA_ROAMING_SETTINGS'],
  nfc:['NFC','android.settings.NFC_SETTINGS'],
  lokasi:['Lokasi','android.settings.LOCATION_SOURCE_SETTINGS'],
  layar:['Layar (kecerahan, waktu layar mati)','android.settings.DISPLAY_SETTINGS'],
  suara:['Suara & getar','android.settings.SOUND_SETTINGS'],
  notifikasi:['Notifikasi','android.settings.NOTIFICATION_SETTINGS'],
  jangan_ganggu:['Jangan ganggu','android.settings.ZEN_MODE_PRIORITY_SETTINGS'],
  baterai:['Penghemat baterai','android.settings.BATTERY_SAVER_SETTINGS'],
  penyimpanan:['Penyimpanan','android.settings.INTERNAL_STORAGE_SETTINGS'],
  aplikasi:['Daftar aplikasi','android.settings.APPLICATION_SETTINGS'],
  aplikasi_bawaan:['Aplikasi bawaan','android.settings.MANAGE_DEFAULT_APPS_SETTINGS'],
  tanggal_waktu:['Tanggal & waktu','android.settings.DATE_SETTINGS'],
  bahasa:['Bahasa','android.settings.LOCALE_SETTINGS'],
  keyboard:['Keyboard','android.settings.INPUT_METHOD_SETTINGS'],
  keamanan:['Keamanan','android.settings.SECURITY_SETTINGS'],
  privasi:['Privasi','android.settings.PRIVACY_SETTINGS'],
  aksesibilitas:['Aksesibilitas','android.settings.ACCESSIBILITY_SETTINGS'],
  akun:['Akun','android.settings.SYNC_SETTINGS'],
  cast:['Transmisi layar','android.settings.CAST_SETTINGS'],
  lampu_malam:['Lampu malam','android.settings.NIGHT_DISPLAY_SETTINGS'],
  tentang:['Tentang ponsel','android.settings.DEVICE_INFO_SETTINGS'],
  opsi_developer:['Opsi developer','android.settings.APPLICATION_DEVELOPMENT_SETTINGS'],
}

// Phone keys and panels. Each value is one fixed shell command.
const androidKeys={
  kembali:['Kembali','input keyevent KEYCODE_BACK'],
  beranda:['Beranda','input keyevent KEYCODE_HOME'],
  terbaru:['Aplikasi terbaru','input keyevent KEYCODE_APP_SWITCH'],
  volume_naik:['Volume naik','input keyevent KEYCODE_VOLUME_UP'],
  volume_turun:['Volume turun','input keyevent KEYCODE_VOLUME_DOWN'],
  senyap:['Bisukan / bunyikan','input keyevent KEYCODE_VOLUME_MUTE'],
  putar_jeda:['Putar / jeda musik atau video','input keyevent KEYCODE_MEDIA_PLAY_PAUSE'],
  lagu_berikutnya:['Lagu berikutnya','input keyevent KEYCODE_MEDIA_NEXT'],
  lagu_sebelumnya:['Lagu sebelumnya','input keyevent KEYCODE_MEDIA_PREVIOUS'],
  notifikasi:['Buka panel notifikasi','cmd statusbar expand-notifications'],
  pengaturan_cepat:['Buka pengaturan cepat (Wi-Fi, senter, dll.)','cmd statusbar expand-settings'],
  tutup_panel:['Tutup panel notifikasi','cmd statusbar collapse'],
  tangkap_layar:['Tangkapan layar','input keyevent KEYCODE_SYSRQ'],
  bangunkan:['Nyalakan layar','input keyevent KEYCODE_WAKEUP'],
}

// Links an app on the phone opens: the dialer shows the number (it does not call), a chat opens with the text
// typed in (it is not sent). The value is checked and built here.
const androidLinks={
  telepon:{label:'Buka nomor di aplikasi Telepon (tidak langsung menelepon)',action:'android.intent.action.DIAL',build:v=>phoneNumber(v)&&'tel:'+phoneNumber(v)},
  sms:{label:'Buka SMS ke nomor itu (belum terkirim)',action:'android.intent.action.SENDTO',build:v=>phoneNumber(v)&&'smsto:'+phoneNumber(v)},
  email:{label:'Buka email baru ke alamat itu (belum terkirim)',action:'android.intent.action.SENDTO',build:v=>/^[\w.+-]{1,64}@[\w-]{1,63}(?:\.[\w-]{1,63})+$/.test(v)&&'mailto:'+v},
  peta:{label:'Cari tempat di aplikasi peta',action:'android.intent.action.VIEW',build:v=>v.trim()&&v.length<=120&&'geo:0,0?q='+encodeURIComponent(v.trim())},
  web:{label:'Buka alamat web di browser HP',action:'android.intent.action.VIEW',build:v=>/^https:\/\/[\w.-]+\.[a-z]{2,}(?:[/?#][^\s'"`\\]*)?$/i.test(v)&&v.length<=400&&v},
  whatsapp:{label:'Buka chat WhatsApp ke nomor itu (pesan belum terkirim)',action:'android.intent.action.VIEW',build:v=>phoneNumber(v)&&'https://wa.me/'+phoneNumber(v).replace(/^\+/,'').replace(/^0/,'62')},
}
function phoneNumber(value){
  const digits=String(value||'').replace(/[\s().-]/g,'')
  return /^\+?\d{6,15}$/.test(digits)?digits:''
}
// A value is quoted once for the phone's shell: only these characters reach it.
const shellSafe=text=>/^[\w:/?#=&%+.,@~-]+$/.test(text)

// Short lines the model reads, so it knows these exist and when they beat clicking.
const shortList=table=>Object.entries(table).map(([id,[label]])=>id+' ('+label+')').join(', ')
const windowsGuide='Fungsi bawaan Windows (lebih cepat dan pasti daripada mencari tombol di layar): '+
  'komputer_pengaturan membuka halaman Pengaturan langsung, misalnya bluetooth, wifi, layar, suara, aplikasi_bawaan. '+
  'komputer_pintasan menekan pintasan keyboard bernama, misalnya simpan, salin, tempel, cari_di_halaman, tab_baru, tampilkan_desktop. '+
  'Sesudah membuka Pengaturan, lihat jendela "Pengaturan" dengan komputer_lihat lalu klik sakelarnya. Pintasan app hanya untuk aplikasi tugas ini.'
const androidGuide='Fungsi bawaan Android (lebih cepat dan pasti daripada mencari di layar): '+
  'hp_pengaturan membuka halaman Pengaturan langsung, misalnya wifi, bluetooth, layar, suara, baterai. '+
  'hp_tombol juga punya volume_naik, volume_turun, senyap, putar_jeda, notifikasi, pengaturan_cepat, tangkap_layar. '+
  'hp_tautan membuka telepon, sms, email, peta, web, atau chat whatsapp ke nomor tertentu; tidak ada yang langsung menelepon atau mengirim. '+
  'Sesudahnya lihat layar dengan hp_lihat untuk memastikan.'

// What can and cannot be done with an iPhone, said the same way everywhere.
const iphone='iPhone belum bisa dikendalikan dari Cik Hermes. Apple tidak memberi jalur seperti adb di Android: '+
  'dari laptop Windows hanya bisa membaca info dan mengambil tangkapan layar lewat kabel, sedangkan mengetuk dan mengetik butuh '+
  'aplikasi pembantu (WebDriverAgent) yang dipasang dan ditandatangani di iPhone dengan Apple ID, dan harus diperbarui tiap minggu untuk Apple ID gratis. '+
  'Dengan Mac (macOS 15 ke atas, iOS 18 ke atas), iPhone Mirroring bisa menampilkan iPhone di Mac, tapi Apple tidak menyediakan cara resmi untuk mengendalikannya lewat program.'

module.exports={windowsSettings,windowsShortcuts,androidSettings,androidKeys,androidLinks,phoneNumber,shellSafe,shortList,windowsGuide,androidGuide,iphone}
