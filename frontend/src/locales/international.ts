/**
 * International UI strings, in the exact order of TRANSLATION_KEYS
 * (see lib/i18n.tsx). A unit check in i18n verifies length and placeholders.
 */
const international: Record<string, string[]> = {
  es: [
    'Panel', 'Eventos', 'Alertas', 'Análisis', 'Gestión', 'Acerca de', 'Cerrar sesión', 'Creado por',
    'En vivo', 'Actualizado', 'Cargando…', 'Actualizar', 'Oficial', 'No verificado', 'Abrir fuente oficial', 'Abrir en Google Maps', 'Ver detalles', 'Ver todo', 'Aún no hay nada que mostrar.', 'Gravedad', 'Ubicación', 'País', 'Tipo', 'Fuente', 'Hora', 'ahora mismo', 'hace {n} min', 'hace {n} h', 'hace {n} d',
    'Visión global', 'Imagen en vivo de eventos verificados en todo el mundo. Se actualiza sola.', 'Eventos · últimas 24 h', 'Países afectados', 'Alertas activas', 'Gravedad máxima', 'Mapa mundial en vivo', 'Solo se muestran eventos con coordenadas exactas.', 'Eventos verificados más recientes', 'Aún no hay eventos verificados en los últimos 30 días. El rastreador revisa las fuentes oficiales cada 2 minutos.', 'Las fuentes oficiales se revisan automáticamente cada 2 minutos',
    'Eventos', 'Busca e inspecciona cada registro verificado con su fuente original.', 'Buscar título, lugar o fuente…', 'Todas las fuentes', 'Todos los países', 'Todos los tipos', 'Mostrando {shown} de {total}',
    'Alertas', 'Alertas de riesgo generadas a partir de eventos verificados. Revisa, reconoce y resuelve.', 'Análisis', 'Tendencias de riesgo calculadas a partir de eventos verificados almacenados.',
    'Gestión', 'Tus preferencias y controles del espacio de trabajo.', 'Preferencias', 'Idioma', 'Cambia toda la aplicación y el asistente de IA. El texto de las fuentes oficiales se mantiene en su idioma original.', 'Actualizar pantallas automáticamente', 'Las páginas cargan los datos más recientes por sí solas.', 'Intervalo de actualización', '{n} segundos', 'Categorías de interés', 'Elige lo que más te importa.', 'Acciones del espacio de trabajo', 'Sincronizar fuentes oficiales ahora', 'Sincronizando…', 'Recalcular puntuaciones de riesgo', 'Eliminar todas las alertas', 'Eliminar todos los datos del espacio', 'Última sincronización', 'Acerca de SHARVAGYA.AI',
  ],
  fr: [
    'Tableau de bord', 'Événements', 'Alertes', 'Analyses', 'Gestion', 'À propos', 'Se déconnecter', 'Créé par',
    'En direct', 'Mis à jour', 'Chargement…', 'Actualiser', 'Officiel', 'Non vérifié', 'Ouvrir la source officielle', 'Ouvrir dans Google Maps', 'Voir les détails', 'Tout voir', 'Rien à afficher pour le moment.', 'Gravité', 'Lieu', 'Pays', 'Type', 'Source', 'Heure', 'à l’instant', 'il y a {n} min', 'il y a {n} h', 'il y a {n} j',
    'Vue mondiale', 'Image en direct des événements vérifiés dans le monde. Mise à jour automatique.', 'Événements · 24 dernières h', 'Pays touchés', 'Alertes actives', 'Gravité maximale', 'Carte du monde en direct', 'Seuls les événements aux coordonnées exactes sont affichés.', 'Derniers événements vérifiés', 'Aucun événement vérifié au cours des 30 derniers jours. Le robot vérifie les sources officielles toutes les 2 minutes.', 'Les sources officielles sont vérifiées automatiquement toutes les 2 minutes',
    'Événements', 'Recherchez et examinez chaque enregistrement vérifié avec sa source d’origine.', 'Rechercher un titre, un lieu ou une source…', 'Toutes les sources', 'Tous les pays', 'Tous les types', '{shown} sur {total} affichés',
    'Alertes', 'Alertes de risque issues d’événements vérifiés. Examinez, prenez en compte et résolvez.', 'Analyses', 'Tendances de risque calculées à partir des événements vérifiés enregistrés.',
    'Gestion', 'Vos préférences et les contrôles de l’espace de travail.', 'Préférences', 'Langue', 'Change toute l’application et l’assistant IA. Le texte des sources officielles reste dans sa langue d’origine.', 'Actualisation automatique', 'Les pages chargent elles-mêmes les données les plus récentes.', 'Intervalle d’actualisation', '{n} secondes', 'Centres d’intérêt', 'Choisissez ce qui compte le plus pour vous.', 'Actions de l’espace de travail', 'Synchroniser les sources officielles', 'Synchronisation…', 'Recalculer les scores de risque', 'Supprimer toutes les alertes', 'Supprimer toutes les données', 'Dernière synchronisation', 'À propos de SHARVAGYA.AI',
  ],
  de: [
    'Dashboard', 'Ereignisse', 'Warnungen', 'Analysen', 'Verwaltung', 'Über', 'Abmelden', 'Erstellt von',
    'Live', 'Aktualisiert', 'Wird geladen…', 'Aktualisieren', 'Offiziell', 'Nicht verifiziert', 'Offizielle Quelle öffnen', 'In Google Maps öffnen', 'Details ansehen', 'Alle ansehen', 'Noch nichts anzuzeigen.', 'Schweregrad', 'Ort', 'Land', 'Typ', 'Quelle', 'Zeit', 'gerade eben', 'vor {n} Min.', 'vor {n} Std.', 'vor {n} T.',
    'Globale Übersicht', 'Live-Bild verifizierter Ereignisse weltweit. Aktualisiert sich automatisch.', 'Ereignisse · letzte 24 Std.', 'Betroffene Länder', 'Aktive Warnungen', 'Höchster Schweregrad', 'Live-Weltkarte', 'Nur Ereignisse mit exakten Koordinaten werden angezeigt.', 'Neueste verifizierte Ereignisse', 'In den letzten 30 Tagen noch keine verifizierten Ereignisse. Der Crawler prüft offizielle Feeds alle 2 Minuten.', 'Offizielle Feeds werden alle 2 Minuten automatisch geprüft',
    'Ereignisse', 'Jeden verifizierten Eintrag mit seiner Originalquelle suchen und prüfen.', 'Titel, Ort oder Quelle suchen…', 'Alle Quellen', 'Alle Länder', 'Alle Typen', '{shown} von {total} angezeigt',
    'Warnungen', 'Risikowarnungen aus verifizierten Ereignissen. Prüfen, bestätigen und lösen.', 'Analysen', 'Risikotrends aus gespeicherten verifizierten Ereignissen.',
    'Verwaltung', 'Ihre Einstellungen und Arbeitsbereich-Steuerung.', 'Einstellungen', 'Sprache', 'Ändert die gesamte App und den KI-Assistenten. Texte offizieller Quellen bleiben in der Originalsprache.', 'Bildschirme automatisch aktualisieren', 'Seiten laden die neuesten Daten selbst.', 'Aktualisierungsintervall', '{n} Sekunden', 'Interessenskategorien', 'Wählen Sie, was Ihnen am wichtigsten ist.', 'Arbeitsbereich-Aktionen', 'Offizielle Feeds jetzt synchronisieren', 'Synchronisiere…', 'Risikowerte neu berechnen', 'Alle Warnungen löschen', 'Alle Arbeitsbereichsdaten löschen', 'Letzte Synchronisierung', 'Über SHARVAGYA.AI',
  ],
  pt: [
    'Painel', 'Eventos', 'Alertas', 'Análises', 'Gestão', 'Sobre', 'Sair', 'Criado por',
    'Ao vivo', 'Atualizado', 'Carregando…', 'Atualizar', 'Oficial', 'Não verificado', 'Abrir fonte oficial', 'Abrir no Google Maps', 'Ver detalhes', 'Ver tudo', 'Ainda não há nada para mostrar.', 'Gravidade', 'Local', 'País', 'Tipo', 'Fonte', 'Hora', 'agora mesmo', 'há {n} min', 'há {n} h', 'há {n} d',
    'Visão global', 'Imagem ao vivo de eventos verificados no mundo todo. Atualiza sozinha.', 'Eventos · últimas 24 h', 'Países afetados', 'Alertas ativos', 'Gravidade máxima', 'Mapa-múndi ao vivo', 'Apenas eventos com coordenadas exatas são mostrados.', 'Eventos verificados mais recentes', 'Ainda não há eventos verificados nos últimos 30 dias. O rastreador verifica as fontes oficiais a cada 2 minutos.', 'As fontes oficiais são verificadas automaticamente a cada 2 minutos',
    'Eventos', 'Pesquise e inspecione cada registro verificado com sua fonte original.', 'Pesquisar título, local ou fonte…', 'Todas as fontes', 'Todos os países', 'Todos os tipos', 'Mostrando {shown} de {total}',
    'Alertas', 'Alertas de risco gerados a partir de eventos verificados. Revise, reconheça e resolva.', 'Análises', 'Tendências de risco calculadas a partir de eventos verificados armazenados.',
    'Gestão', 'Suas preferências e controles do espaço de trabalho.', 'Preferências', 'Idioma', 'Muda todo o aplicativo e o assistente de IA. O texto das fontes oficiais permanece no idioma original.', 'Atualizar telas automaticamente', 'As páginas carregam os dados mais recentes sozinhas.', 'Intervalo de atualização', '{n} segundos', 'Categorias de interesse', 'Escolha o que mais importa para você.', 'Ações do espaço de trabalho', 'Sincronizar fontes oficiais agora', 'Sincronizando…', 'Recalcular pontuações de risco', 'Excluir todos os alertas', 'Excluir todos os dados', 'Última sincronização', 'Sobre o SHARVAGYA.AI',
  ],
  it: [
    'Dashboard', 'Eventi', 'Avvisi', 'Analisi', 'Gestione', 'Informazioni', 'Esci', 'Creato da',
    'In diretta', 'Aggiornato', 'Caricamento…', 'Aggiorna', 'Ufficiale', 'Non verificato', 'Apri fonte ufficiale', 'Apri in Google Maps', 'Vedi dettagli', 'Vedi tutto', 'Ancora niente da mostrare.', 'Gravità', 'Luogo', 'Paese', 'Tipo', 'Fonte', 'Ora', 'proprio ora', '{n} min fa', '{n} h fa', '{n} g fa',
    'Panoramica globale', 'Immagine in diretta degli eventi verificati nel mondo. Si aggiorna da sola.', 'Eventi · ultime 24 h', 'Paesi colpiti', 'Avvisi attivi', 'Gravità massima', 'Mappa del mondo in diretta', 'Sono mostrati solo eventi con coordinate esatte.', 'Ultimi eventi verificati', 'Nessun evento verificato negli ultimi 30 giorni. Il crawler controlla le fonti ufficiali ogni 2 minuti.', 'Le fonti ufficiali vengono controllate automaticamente ogni 2 minuti',
    'Eventi', 'Cerca ed esamina ogni record verificato con la sua fonte originale.', 'Cerca titolo, luogo o fonte…', 'Tutte le fonti', 'Tutti i paesi', 'Tutti i tipi', 'Visualizzati {shown} di {total}',
    'Avvisi', 'Avvisi di rischio generati da eventi verificati. Esamina, conferma e risolvi.', 'Analisi', 'Tendenze di rischio calcolate dagli eventi verificati salvati.',
    'Gestione', 'Le tue preferenze e i controlli dello spazio di lavoro.', 'Preferenze', 'Lingua', 'Cambia l’intera app e l’assistente IA. Il testo delle fonti ufficiali resta nella lingua originale.', 'Aggiorna schermate automaticamente', 'Le pagine caricano da sole i dati più recenti.', 'Intervallo di aggiornamento', '{n} secondi', 'Categorie di interesse', 'Scegli ciò che ti interessa di più.', 'Azioni dello spazio di lavoro', 'Sincronizza ora le fonti ufficiali', 'Sincronizzazione…', 'Ricalcola i punteggi di rischio', 'Elimina tutti gli avvisi', 'Elimina tutti i dati', 'Ultima sincronizzazione', 'Informazioni su SHARVAGYA.AI',
  ],
  ru: [
    'Панель', 'События', 'Оповещения', 'Аналитика', 'Управление', 'О программе', 'Выйти', 'Создатель',
    'В эфире', 'Обновлено', 'Загрузка…', 'Обновить', 'Официальный', 'Не проверено', 'Открыть официальный источник', 'Открыть в Google Maps', 'Подробнее', 'Показать все', 'Пока нечего показать.', 'Серьёзность', 'Место', 'Страна', 'Тип', 'Источник', 'Время', 'только что', '{n} мин назад', '{n} ч назад', '{n} дн назад',
    'Мировой обзор', 'Живая картина проверенных событий по всему миру. Обновляется автоматически.', 'События · за 24 ч', 'Затронутые страны', 'Активные оповещения', 'Макс. серьёзность', 'Живая карта мира', 'Показаны только события с точными координатами.', 'Новейшие проверенные события', 'За последние 30 дней проверенных событий пока нет. Сканер проверяет официальные ленты каждые 2 минуты.', 'Официальные ленты проверяются автоматически каждые 2 минуты',
    'События', 'Ищите и изучайте каждую проверенную запись с её первоисточником.', 'Поиск по заголовку, месту или источнику…', 'Все источники', 'Все страны', 'Все типы', 'Показано {shown} из {total}',
    'Оповещения', 'Оповещения о рисках на основе проверенных событий. Изучайте, подтверждайте и закрывайте.', 'Аналитика', 'Тенденции рисков по сохранённым проверенным событиям.',
    'Управление', 'Ваши настройки и управление рабочим пространством.', 'Настройки', 'Язык', 'Меняет всё приложение и ИИ-помощника. Текст официальных источников остаётся на языке оригинала.', 'Автообновление экранов', 'Страницы сами загружают свежие данные.', 'Интервал обновления', '{n} секунд', 'Категории интересов', 'Выберите, что для вас важнее всего.', 'Действия рабочего пространства', 'Синхронизировать официальные ленты', 'Синхронизация…', 'Пересчитать оценки риска', 'Удалить все оповещения', 'Удалить все данные', 'Последняя синхронизация', 'О SHARVAGYA.AI',
  ],
  ar: [
    'لوحة التحكم', 'الأحداث', 'التنبيهات', 'التحليلات', 'الإدارة', 'حول', 'تسجيل الخروج', 'من إعداد',
    'مباشر', 'تم التحديث', 'جارٍ التحميل…', 'تحديث', 'رسمي', 'غير مُتحقَّق منه', 'فتح المصدر الرسمي', 'فتح في خرائط Google', 'عرض التفاصيل', 'عرض الكل', 'لا يوجد ما يُعرض بعد.', 'الخطورة', 'الموقع', 'الدولة', 'النوع', 'المصدر', 'الوقت', 'الآن', 'قبل {n} دقيقة', 'قبل {n} ساعة', 'قبل {n} يوم',
    'نظرة عالمية', 'صورة مباشرة للأحداث المُتحقَّق منها حول العالم. تتحدث تلقائيًا.', 'الأحداث · آخر 24 ساعة', 'الدول المتأثرة', 'التنبيهات النشطة', 'أعلى خطورة', 'خريطة العالم المباشرة', 'تُعرض فقط الأحداث ذات الإحداثيات الدقيقة.', 'أحدث الأحداث المُتحقَّق منها', 'لا توجد أحداث مُتحقَّق منها خلال آخر 30 يومًا بعد. يفحص الزاحف المصادر الرسمية كل دقيقتين.', 'تُفحص المصادر الرسمية تلقائيًا كل دقيقتين',
    'الأحداث', 'ابحث وافحص كل سجل مُتحقَّق منه مع مصدره الأصلي.', 'ابحث بالعنوان أو المكان أو المصدر…', 'كل المصادر', 'كل الدول', 'كل الأنواع', 'عرض {shown} من {total}',
    'التنبيهات', 'تنبيهات مخاطر ناتجة عن أحداث مُتحقَّق منها. راجِع واعترف وعالِج.', 'التحليلات', 'اتجاهات المخاطر المحسوبة من الأحداث المُتحقَّق منها المخزنة.',
    'الإدارة', 'تفضيلاتك وأدوات التحكم في مساحة العمل.', 'التفضيلات', 'اللغة', 'يتغير التطبيق بالكامل ومساعد الذكاء الاصطناعي. يبقى نص المصادر الرسمية بلغته الأصلية.', 'تحديث الشاشات تلقائيًا', 'تحمّل الصفحات أحدث البيانات بنفسها.', 'فاصل التحديث', '{n} ثانية', 'فئات الاهتمام', 'اختر ما يهمك أكثر.', 'إجراءات مساحة العمل', 'مزامنة المصادر الرسمية الآن', 'جارٍ المزامنة…', 'إعادة حساب درجات المخاطر', 'حذف كل التنبيهات', 'حذف كل بيانات مساحة العمل', 'آخر مزامنة', 'حول SHARVAGYA.AI',
  ],
  tr: [
    'Pano', 'Olaylar', 'Uyarılar', 'Analiz', 'Yönetim', 'Hakkında', 'Çıkış yap', 'Geliştiren',
    'Canlı', 'Güncellendi', 'Yükleniyor…', 'Yenile', 'Resmî', 'Doğrulanmadı', 'Resmî kaynağı aç', 'Google Haritalar’da aç', 'Ayrıntıları gör', 'Tümünü gör', 'Henüz gösterilecek bir şey yok.', 'Şiddet', 'Konum', 'Ülke', 'Tür', 'Kaynak', 'Zaman', 'az önce', '{n} dk önce', '{n} sa önce', '{n} g önce',
    'Küresel görünüm', 'Dünya genelinde doğrulanmış olayların canlı görüntüsü. Kendiliğinden güncellenir.', 'Olaylar · son 24 sa', 'Etkilenen ülkeler', 'Aktif uyarılar', 'En yüksek şiddet', 'Canlı dünya haritası', 'Yalnızca kesin koordinatlı olaylar gösterilir.', 'En yeni doğrulanmış olaylar', 'Son 30 günde henüz doğrulanmış olay yok. Tarayıcı resmî akışları 2 dakikada bir kontrol eder.', 'Resmî akışlar 2 dakikada bir otomatik kontrol edilir',
    'Olaylar', 'Doğrulanmış her kaydı orijinal kaynağıyla arayın ve inceleyin.', 'Başlık, yer veya kaynak ara…', 'Tüm kaynaklar', 'Tüm ülkeler', 'Tüm türler', '{total} kayıttan {shown} gösteriliyor',
    'Uyarılar', 'Doğrulanmış olaylardan oluşan risk uyarıları. İnceleyin, onaylayın ve çözün.', 'Analiz', 'Kayıtlı doğrulanmış olaylardan hesaplanan risk eğilimleri.',
    'Yönetim', 'Tercihleriniz ve çalışma alanı denetimleri.', 'Tercihler', 'Dil', 'Tüm uygulama ve yapay zekâ asistanı değişir. Resmî kaynak metni orijinal dilinde kalır.', 'Ekranları otomatik yenile', 'Sayfalar en yeni verileri kendisi yükler.', 'Yenileme aralığı', '{n} saniye', 'İlgi kategorileri', 'Sizin için en önemli olanı seçin.', 'Çalışma alanı işlemleri', 'Resmî akışları şimdi eşitle', 'Eşitleniyor…', 'Risk puanlarını yeniden hesapla', 'Tüm uyarıları sil', 'Tüm çalışma alanı verilerini sil', 'Son eşitleme', 'SHARVAGYA.AI hakkında',
  ],
  id: [
    'Dasbor', 'Peristiwa', 'Peringatan', 'Analitik', 'Kelola', 'Tentang', 'Keluar', 'Dibuat oleh',
    'Langsung', 'Diperbarui', 'Memuat…', 'Muat ulang', 'Resmi', 'Belum terverifikasi', 'Buka sumber resmi', 'Buka di Google Maps', 'Lihat detail', 'Lihat semua', 'Belum ada yang bisa ditampilkan.', 'Tingkat keparahan', 'Lokasi', 'Negara', 'Jenis', 'Sumber', 'Waktu', 'baru saja', '{n} mnt lalu', '{n} jam lalu', '{n} hr lalu',
    'Ikhtisar global', 'Gambaran langsung peristiwa terverifikasi di seluruh dunia. Diperbarui otomatis.', 'Peristiwa · 24 jam terakhir', 'Negara terdampak', 'Peringatan aktif', 'Keparahan tertinggi', 'Peta dunia langsung', 'Hanya peristiwa dengan koordinat tepat yang ditampilkan.', 'Peristiwa terverifikasi terbaru', 'Belum ada peristiwa terverifikasi dalam 30 hari terakhir. Perayap memeriksa sumber resmi setiap 2 menit.', 'Sumber resmi diperiksa otomatis setiap 2 menit',
    'Peristiwa', 'Cari dan periksa setiap catatan terverifikasi beserta sumber aslinya.', 'Cari judul, tempat, atau sumber…', 'Semua sumber', 'Semua negara', 'Semua jenis', 'Menampilkan {shown} dari {total}',
    'Peringatan', 'Peringatan risiko dari peristiwa terverifikasi. Tinjau, akui, dan selesaikan.', 'Analitik', 'Tren risiko yang dihitung dari peristiwa terverifikasi yang tersimpan.',
    'Kelola', 'Preferensi dan kontrol ruang kerja Anda.', 'Preferensi', 'Bahasa', 'Mengubah seluruh aplikasi dan asisten AI. Teks sumber resmi tetap dalam bahasa aslinya.', 'Muat ulang layar otomatis', 'Halaman memuat data terbaru dengan sendirinya.', 'Interval muat ulang', '{n} detik', 'Kategori minat', 'Pilih yang paling penting bagi Anda.', 'Tindakan ruang kerja', 'Sinkronkan sumber resmi sekarang', 'Menyinkronkan…', 'Hitung ulang skor risiko', 'Hapus semua peringatan', 'Hapus semua data ruang kerja', 'Sinkronisasi terakhir', 'Tentang SHARVAGYA.AI',
  ],
  zh: [
    '仪表板', '事件', '警报', '分析', '管理', '关于', '退出登录', '开发者',
    '实时', '已更新', '加载中…', '刷新', '官方', '未经核实', '打开官方来源', '在 Google 地图中打开', '查看详情', '查看全部', '暂无内容。', '严重程度', '地点', '国家', '类型', '来源', '时间', '刚刚', '{n} 分钟前', '{n} 小时前', '{n} 天前',
    '全球概览', '全球已核实事件的实时画面，自动更新。', '事件 · 过去 24 小时', '受影响国家', '活跃警报', '最高严重程度', '实时世界地图', '仅显示具有精确坐标的事件。', '最新已核实事件', '过去 30 天内暂无已核实事件。爬虫每 2 分钟检查一次官方信息源。', '官方信息源每 2 分钟自动检查一次',
    '事件', '搜索并查看每条已核实记录及其原始来源。', '搜索标题、地点或来源…', '所有来源', '所有国家', '所有类型', '显示 {total} 条中的 {shown} 条',
    '警报', '根据已核实事件生成的风险警报。请审阅、确认并处理。', '分析', '根据已存储的已核实事件计算的风险趋势。',
    '管理', '您的偏好设置和工作区控制。', '偏好设置', '语言', '整个应用和 AI 助手都会切换。官方来源文本保持原始语言。', '自动刷新页面', '页面会自动加载最新数据。', '刷新间隔', '{n} 秒', '兴趣类别', '选择您最关心的内容。', '工作区操作', '立即同步官方信息源', '同步中…', '重新计算风险评分', '删除所有警报', '删除所有工作区数据', '上次同步', '关于 SHARVAGYA.AI',
  ],
  ja: [
    'ダッシュボード', 'イベント', 'アラート', '分析', '管理', '概要', 'サインアウト', '作成者',
    'ライブ', '更新', '読み込み中…', '更新する', '公式', '未検証', '公式ソースを開く', 'Google マップで開く', '詳細を見る', 'すべて見る', 'まだ表示するものはありません。', '深刻度', '場所', '国', '種類', 'ソース', '時刻', 'たった今', '{n} 分前', '{n} 時間前', '{n} 日前',
    'グローバル概要', '世界中の検証済みイベントをライブで表示。自動で更新されます。', 'イベント · 過去 24 時間', '影響を受けた国', '有効なアラート', '最大深刻度', 'ライブ世界地図', '正確な座標を持つイベントのみ表示しています。', '最新の検証済みイベント', '過去 30 日間に検証済みイベントはまだありません。クローラーは 2 分ごとに公式フィードを確認します。', '公式フィードは 2 分ごとに自動で確認されます',
    'イベント', '検証済みの各記録を元のソースとともに検索・確認できます。', 'タイトル、場所、ソースを検索…', 'すべてのソース', 'すべての国', 'すべての種類', '{total} 件中 {shown} 件を表示',
    'アラート', '検証済みイベントから生成されたリスクアラート。確認、承認、解決してください。', '分析', '保存された検証済みイベントから算出したリスク傾向。',
    '管理', 'ユーザー設定とワークスペースの管理。', '設定', '言語', 'アプリ全体と AI アシスタントが切り替わります。公式ソースの本文は元の言語のままです。', '画面を自動更新', 'ページが最新データを自動で読み込みます。', '更新間隔', '{n} 秒', '関心カテゴリ', '最も重要なものを選んでください。', 'ワークスペース操作', '公式フィードを今すぐ同期', '同期中…', 'リスクスコアを再計算', 'すべてのアラートを削除', 'すべてのワークスペースデータを削除', '最終同期', 'SHARVAGYA.AI について',
  ],
  ko: [
    '대시보드', '이벤트', '경보', '분석', '관리', '소개', '로그아웃', '제작자',
    '실시간', '업데이트됨', '불러오는 중…', '새로고침', '공식', '검증되지 않음', '공식 출처 열기', 'Google 지도에서 열기', '자세히 보기', '모두 보기', '아직 표시할 내용이 없습니다.', '심각도', '위치', '국가', '유형', '출처', '시간', '방금', '{n}분 전', '{n}시간 전', '{n}일 전',
    '글로벌 개요', '전 세계 검증된 이벤트의 실시간 현황. 자동으로 업데이트됩니다.', '이벤트 · 최근 24시간', '영향받은 국가', '활성 경보', '최고 심각도', '실시간 세계 지도', '정확한 좌표가 있는 이벤트만 표시됩니다.', '최신 검증 이벤트', '최근 30일 동안 검증된 이벤트가 아직 없습니다. 크롤러가 2분마다 공식 피드를 확인합니다.', '공식 피드는 2분마다 자동으로 확인됩니다',
    '이벤트', '검증된 모든 기록을 원본 출처와 함께 검색하고 확인하세요.', '제목, 장소 또는 출처 검색…', '모든 출처', '모든 국가', '모든 유형', '{total}개 중 {shown}개 표시',
    '경보', '검증된 이벤트에서 생성된 위험 경보입니다. 검토, 확인 및 해결하세요.', '분석', '저장된 검증 이벤트로 계산한 위험 추세.',
    '관리', '내 설정 및 워크스페이스 제어.', '설정', '언어', '앱 전체와 AI 도우미가 바뀝니다. 공식 출처의 원문은 원래 언어로 유지됩니다.', '화면 자동 새로고침', '페이지가 최신 데이터를 스스로 불러옵니다.', '새로고침 간격', '{n}초', '관심 분야', '가장 중요한 것을 선택하세요.', '워크스페이스 작업', '지금 공식 피드 동기화', '동기화 중…', '위험 점수 다시 계산', '모든 경보 삭제', '모든 워크스페이스 데이터 삭제', '마지막 동기화', 'SHARVAGYA.AI 소개',
  ],
};

export default international;
