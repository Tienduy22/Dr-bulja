/** Curated, locale-specific text for the approved archive presentation.
 * Scientific entries and their editorial metadata continue to come from EmDash.
 * Do not use this for article content or infer translated slugs.
 */
import type { SiteLocale } from "./locale";
const translations: Record<string, readonly [string,string,string,string,string,string]> = {
  "Skip to content": [
    "Aller au contenu",
    "Zum Inhalt springen",
    "Saltar al contenido",
    "本文へ移動",
    "본문으로 이동",
    "跳转至正文"
  ],
  "Skip to products": [
    "Aller aux produits",
    "Zu den Produkten",
    "Ir a productos",
    "製品へ移動",
    "제품으로 이동",
    "跳转至产品"
  ],
  "Skip to solutions": [
    "Aller aux solutions",
    "Zu den Lösungen",
    "Ir a soluciones",
    "ソリューションへ移動",
    "솔루션으로 이동",
    "跳转至解决方案"
  ],
  "Skip to the guides": [
    "Aller aux guides",
    "Zu den Anleitungen",
    "Ir a las guías",
    "ガイドへ移動",
    "가이드로 이동",
    "跳转至指南"
  ],
  "ARCHIVE": [
    "ARCHIVES",
    "ARCHIV",
    "ARCHIVO",
    "アーカイブ",
    "아카이브",
    "档案"
  ],
  "RF / MICROWAVE ENGINEERING": [
    "INGÉNIERIE RF / MICRO-ONDES",
    "HF-/MIKROWELLENTECHNIK",
    "INGENIERÍA RF / MICROONDAS",
    "RF・マイクロ波工学",
    "RF·마이크로파 공학",
    "射频／微波工程"
  ],
  "RF / MM-WAVE ENGINEERING": [
    "INGÉNIERIE RF / ONDES MILLIMÉTRIQUES",
    "HF-/MILLIMETERWELLENTECHNIK",
    "INGENIERÍA RF / ONDAS MILIMÉTRICAS",
    "RF・ミリ波工学",
    "RF·밀리미터파 공학",
    "射频／毫米波工程"
  ],
  "APPLIED ENGINEERING": [
    "INGÉNIERIE APPLIQUÉE",
    "ANGEWANDTE TECHNIK",
    "INGENIERÍA APLICADA",
    "応用工学",
    "응용 공학",
    "应用工程"
  ],
  "ORIGINAL TECHNICAL JOURNAL": [
    "JOURNAL TECHNIQUE ORIGINAL",
    "ORIGINAL-TECHNIKJOURNAL",
    "REVISTA TÉCNICA ORIGINAL",
    "オリジナル技術ジャーナル",
    "원본 기술 저널",
    "原创技术期刊"
  ],
  "ARCHIVE / KNOWLEDGE SERIES": [
    "ARCHIVES / SÉRIE DE CONNAISSANCES",
    "ARCHIV / WISSENSREIHE",
    "ARCHIVO / SERIE DE CONOCIMIENTOS",
    "アーカイブ／知識シリーズ",
    "아카이브 / 기술 지식",
    "档案／知识系列"
  ],
  "View products": [
    "Voir les produits",
    "Produkte ansehen",
    "Ver productos",
    "製品を見る",
    "제품 보기",
    "查看产品"
  ],
  "View services": [
    "Voir les services",
    "Dienstleistungen ansehen",
    "Ver servicios",
    "サービスを見る",
    "서비스 보기",
    "查看服务"
  ],
  "Explore solutions": [
    "Explorer les solutions",
    "Lösungen entdecken",
    "Explorar soluciones",
    "ソリューションを見る",
    "솔루션 살펴보기",
    "探索解决方案"
  ],
  "Explore patents": [
    "Explorer les brevets",
    "Patente entdecken",
    "Explorar patentes",
    "特許を探る",
    "특허 살펴보기",
    "探索专利"
  ],
  "Explore workshops": [
    "Explorer les ateliers",
    "Workshops entdecken",
    "Explorar talleres",
    "ワークショップを見る",
    "워크숍 살펴보기",
    "探索研讨会"
  ],
  "EXPLORE RESEARCHES": [
    "EXPLORER LES RECHERCHES",
    "FORSCHUNGEN ENTDECKEN",
    "EXPLORAR INVESTIGACIONES",
    "研究を見る",
    "연구 살펴보기",
    "探索研究"
  ],
  "Browse guides": [
    "Parcourir les guides",
    "Anleitungen durchsuchen",
    "Ver guías",
    "ガイドを見る",
    "가이드 둘러보기",
    "浏览指南"
  ],
  "ENGINEERING FIELD NOTES": [
    "NOTES D’INGÉNIERIE",
    "TECHNISCHE NOTIZEN",
    "NOTAS DE INGENIERÍA",
    "エンジニアリングノート",
    "엔지니어링 노트",
    "工程技术笔记"
  ],
  "The practical guides": [
    "Les guides pratiques",
    "Die Praxisanleitungen",
    "Las guías prácticas",
    "実践ガイド",
    "실용 가이드",
    "实用指南"
  ],
  "Original articles on designing, analysing and tuning RF components. Choose a topic and read the complete work at its source.": [
    "Articles originaux sur la conception, l’analyse et le réglage des composants RF. Choisissez un thème et consultez l’article complet à sa source.",
    "Originalbeiträge zu Entwurf, Analyse und Abstimmung von HF-Komponenten. Wählen Sie ein Thema und lesen Sie den vollständigen Originalartikel.",
    "Artículos originales sobre diseño, análisis y ajuste de componentes de RF. Elija un tema y lea el trabajo completo en su fuente.",
    "RF部品の設計・解析・調整に関するオリジナル記事です。テーマを選び、原文の全文をご覧ください。",
    "RF 부품 설계·분석·조정에 관한 원문 기사입니다. 주제를 선택하고 원본에서 전체 내용을 확인하세요.",
    "关于射频器件设计、分析与调试的原创文章。选择主题并阅读完整原文。"
  ],
  "READ ORIGINAL ARTICLE ↗": [
    "LIRE L’ARTICLE ORIGINAL ↗",
    "ORIGINALARTIKEL LESEN ↗",
    "LEER ARTÍCULO ORIGINAL ↗",
    "原文を読む ↗",
    "원문 읽기 ↗",
    "阅读原文 ↗"
  ],
  "Original technical figure": [
    "Figure technique originale",
    "Technische Originalabbildung",
    "Figura técnica original",
    "オリジナル技術図",
    "원본 기술 도면",
    "原始技术图示"
  ],
  "Figure unavailable. Open the original article below.": [
    "Figure indisponible. Ouvrez l’article original ci-dessous.",
    "Abbildung nicht verfügbar. Öffnen Sie unten den Originalartikel.",
    "Figura no disponible. Abra el artículo original a continuación.",
    "図を表示できません。下のリンクから原文をご覧ください。",
    "그림을 표시할 수 없습니다. 아래의 원문을 열어 주세요.",
    "无法显示图示。请打开下方原始文章。"
  ],
  "View source article ↗": [
    "Voir l’article source ↗",
    "Quellartikel ansehen ↗",
    "Ver artículo original ↗",
    "元記事を見る ↗",
    "원본 기사 보기 ↗",
    "查看原始文章 ↗"
  ],
  "Jump to a tutorial": [
    "Accéder à un tutoriel",
    "Zu einer Anleitung springen",
    "Ir a un tutorial",
    "チュートリアルへ移動",
    "튜토리얼로 이동",
    "跳转至教程"
  ],
  "Close image viewer": [
    "Fermer la visionneuse",
    "Bildansicht schließen",
    "Cerrar visor de imágenes",
    "画像ビューアを閉じる",
    "이미지 뷰어 닫기",
    "关闭图像查看器"
  ],
  "READ ORIGINAL RESEARCH": [
    "LIRE LA RECHERCHE ORIGINALE",
    "ORIGINALFORSCHUNG LESEN",
    "LEER INVESTIGACIÓN ORIGINAL",
    "原著論文を読む",
    "원본 연구 읽기",
    "阅读原始研究"
  ],
  "01 / EDITOR'S SELECTION": [
    "01 / SÉLECTION ÉDITORIALE",
    "01 / REDAKTIONSAUSWAHL",
    "01 / SELECCIÓN EDITORIAL",
    "01／注目の研究",
    "01 / 편집자 선정",
    "01／编辑精选"
  ],
  "VIEW FULL ARCHIVE": [
    "VOIR LES ARCHIVES",
    "GESAMTES ARCHIV",
    "VER ARCHIVO COMPLETO",
    "アーカイブを見る",
    "전체 아카이브 보기",
    "查看完整档案"
  ],
  "SCIENTIFIC RESEARCH": [
    "RECHERCHE SCIENTIFIQUE",
    "WISSENSCHAFTLICHE FORSCHUNG",
    "INVESTIGACIÓN CIENTÍFICA",
    "科学研究",
    "과학 연구",
    "科学研究"
  ],
  "RESEARCH / SELECTED": [
    "RECHERCHE / SÉLECTION",
    "FORSCHUNG / AUSWAHL",
    "INVESTIGACIÓN / SELECCIÓN",
    "研究／厳選",
    "연구 / 선정",
    "研究／精选"
  ],
  "READ RESEARCH ↗": [
    "LIRE L’ÉTUDE ↗",
    "FORSCHUNG LESEN ↗",
    "LEER INVESTIGACIÓN ↗",
    "研究を読む ↗",
    "연구 읽기 ↗",
    "阅读研究 ↗"
  ],
  "02 / COMPLETE JOURNAL": [
    "02 / JOURNAL COMPLET",
    "02 / GESAMTES JOURNAL",
    "02 / REVISTA COMPLETA",
    "02／研究記事一覧",
    "02 / 전체 저널",
    "02／完整期刊"
  ],
  "Explore the research": [
    "Explorer la recherche",
    "Forschung entdecken",
    "Explorar la investigación",
    "研究を探る",
    "연구 살펴보기",
    "探索研究成果"
  ],
  "Find the right study. Browse by discipline, explore the original figures, and open the full research at its source.": [
    "Trouvez l’étude pertinente par discipline, consultez ses figures d’origine et ouvrez la publication complète.",
    "Finden Sie passende Studien nach Fachgebiet, entdecken Sie Originalabbildungen und öffnen Sie die vollständige Veröffentlichung.",
    "Encuentre el estudio adecuado por disciplina, consulte las figuras originales y abra la investigación completa en su fuente.",
    "分野別に研究を探し、オリジナル図版と研究全文を確認できます。",
    "분야별로 연구를 찾고 원본 그림과 연구 전문을 확인하세요.",
    "按领域浏览研究、查看原始图示并打开完整研究原文。"
  ],
  "ORIGINAL": [
    "D’ORIGINE",
    "ORIGINAL",
    "ORIGINAL",
    "原文",
    "원본",
    "原始"
  ],
  "RESEARCH TITLES": [
    "TITRES DE RECHERCHE",
    "FORSCHUNGSTITEL",
    "TÍTULOS DE INVESTIGACIÓN",
    "研究タイトル",
    "연구 제목",
    "研究标题"
  ],
  "All research": [
    "Toutes les recherches",
    "Alle Forschungen",
    "Todas las investigaciones",
    "すべての研究",
    "전체 연구",
    "全部研究"
  ],
  "Sort articles": [
    "Trier les articles",
    "Artikel sortieren",
    "Ordenar artículos",
    "記事の並べ替え",
    "게시글 정렬",
    "文章排序"
  ],
  "Newest first": [
    "Plus récents d’abord",
    "Neueste zuerst",
    "Más recientes primero",
    "新しい順",
    "최신순",
    "最新优先"
  ],
  "Oldest first": [
    "Plus anciens d’abord",
    "Älteste zuerst",
    "Más antiguos primero",
    "古い順",
    "오래된순",
    "最早优先"
  ],
  "Title A–Z": [
    "Titre A–Z",
    "Titel A–Z",
    "Título A–Z",
    "タイトル順 A–Z",
    "제목순 A–Z",
    "标题 A–Z"
  ],
  "Showing the original research archive": [
    "Affichage des archives de recherche",
    "Anzeige des Forschungsarchivs",
    "Mostrando el archivo de investigación",
    "研究アーカイブを表示中",
    "연구 아카이브 표시 중",
    "正在显示原始研究档案"
  ],
  "Clear filters": [
    "Effacer les filtres",
    "Filter zurücksetzen",
    "Borrar filtros",
    "フィルターを解除",
    "필터 초기화",
    "清除筛选"
  ],
  "⤢ View figure": [
    "⤢ Voir la figure",
    "⤢ Abbildung ansehen",
    "⤢ Ver figura",
    "⤢ 図を見る",
    "⤢ 그림 보기",
    "⤢ 查看图示"
  ],
  "No matching research": [
    "Aucune recherche correspondante",
    "Keine passende Forschung",
    "No hay investigaciones coincidentes",
    "該当する研究はありません",
    "일치하는 연구가 없습니다",
    "没有匹配的研究"
  ],
  "Try a broader keyword or choose a different topic.": [
    "Essayez un mot-clé plus général ou un autre thème.",
    "Verwenden Sie einen allgemeineren Suchbegriff oder wählen Sie ein anderes Thema.",
    "Pruebe otra palabra clave o elija un tema diferente.",
    "キーワードを変えるか、別のテーマを選んでください。",
    "다른 검색어나 주제를 선택해 주세요.",
    "请尝试更宽泛的关键词或其他主题。"
  ],
  "Reset filters": [
    "Réinitialiser les filtres",
    "Filter zurücksetzen",
    "Restablecer filtros",
    "フィルターをリセット",
    "필터 초기화",
    "重置筛选"
  ],
  "JavaScript enables interactive filters. All visible articles remain linked above.": [
    "Les filtres interactifs nécessitent JavaScript. Les liens des articles restent accessibles.",
    "Interaktive Filter benötigen JavaScript. Alle Artikel bleiben über ihre Links erreichbar.",
    "Los filtros interactivos requieren JavaScript. Los artículos siguen accesibles mediante sus enlaces.",
    "絞り込みにはJavaScriptが必要です。記事へのリンクは引き続き利用できます。",
    "대화형 필터에는 JavaScript가 필요합니다. 게시글 링크는 계속 이용할 수 있습니다.",
    "交互式筛选需要 JavaScript，文章链接仍可访问。"
  ],
  "MORE THAN A PUBLICATION LIST": [
    "PLUS QU’UNE LISTE DE PUBLICATIONS",
    "MEHR ALS EINE PUBLIKATIONSLISTE",
    "MÁS QUE UNA LISTA DE PUBLICACIONES",
    "出版物の一覧を超えて",
    "논문 목록 그 이상",
    "不仅仅是出版物列表"
  ],
  "Explore the thinking": [
    "Explorer la réflexion",
    "Den Gedanken entdecken",
    "Explore las ideas",
    "発想を探る",
    "아이디어 살펴보기",
    "探索思路"
  ],
  "behind the technology.": [
    "derrière la technologie.",
    "hinter der Technologie.",
    "tras la tecnología.",
    "技術の背景にある考え方。",
    "기술 이면의 생각.",
    "技术背后的思考。"
  ],
  "Discover the broader work in RF engineering, inventions and applied research.": [
    "Découvrez l’ensemble des travaux en ingénierie RF, inventions et recherche appliquée.",
    "Erfahren Sie mehr über HF-Technik, Erfindungen und angewandte Forschung.",
    "Descubra los trabajos de ingeniería RF, las invenciones y la investigación aplicada.",
    "RF工学、発明、応用研究にわたる幅広い成果をご覧ください。",
    "RF 엔지니어링, 발명 및 응용 연구의 폭넓은 성과를 살펴보세요.",
    "了解射频工程、发明与应用研究领域的更多成果。"
  ],
  "Meet Dr Bulja": [
    "Découvrir Dr Bulja",
    "Dr. Bulja kennenlernen",
    "Conocer al Dr. Bulja",
    "Dr Buljaについて",
    "Dr Bulja 소개",
    "了解 Dr Bulja"
  ],
  "Discuss research": [
    "Discuter de recherche",
    "Forschung besprechen",
    "Hablar de investigación",
    "研究について相談する",
    "연구 문의",
    "探讨研究"
  ],
  "ORIGINAL RESEARCH FIGURE": [
    "FIGURE DE RECHERCHE ORIGINALE",
    "ORIGINAL-FORSCHUNGSABBILDUNG",
    "FIGURA ORIGINAL DE INVESTIGACIÓN",
    "オリジナル研究図",
    "원본 연구 그림",
    "原始研究图示"
  ],
  "OPEN ORIGINAL ↗": [
    "OUVRIR L’ORIGINAL ↗",
    "ORIGINAL ÖFFNEN ↗",
    "ABRIR ORIGINAL ↗",
    "原文を開く ↗",
    "원문 열기 ↗",
    "打开原文 ↗"
  ],
  "Research archive search and filters": [
    "Recherche et filtres des archives",
    "Suche und Filter für Forschungsarchiv",
    "Búsqueda y filtros de investigación",
    "研究アーカイブの検索と絞り込み",
    "연구 아카이브 검색 및 필터",
    "研究档案搜索和筛选"
  ],
  "Filter research topics": [
    "Filtrer les sujets de recherche",
    "Forschungsthemen filtern",
    "Filtrar temas de investigación",
    "研究テーマの絞り込み",
    "연구 주제 필터",
    "筛选研究主题"
  ],
  "Search research articles": [
    "Rechercher des articles de recherche",
    "Forschungsartikel suchen",
    "Buscar artículos de investigación",
    "研究記事を検索",
    "연구 기사 검색",
    "搜索研究文章"
  ],
  "Search visible research…": [
    "Rechercher dans les recherches affichées…",
    "Sichtbare Forschung durchsuchen…",
    "Buscar investigación visible…",
    "表示中の研究を検索…",
    "표시된 연구 검색…",
    "搜索当前研究…"
  ],
  "Display mode": [
    "Mode d’affichage",
    "Ansichtsmodus",
    "Modo de visualización",
    "表示モード",
    "보기 방식",
    "显示模式"
  ],
  "Grid view": [
    "Vue grille",
    "Rasteransicht",
    "Vista en cuadrícula",
    "グリッド表示",
    "격자 보기",
    "网格视图"
  ],
  "List view": [
    "Vue liste",
    "Listenansicht",
    "Vista de lista",
    "リスト表示",
    "목록 보기",
    "列表视图"
  ],
  "Original research figure": [
    "Figure de recherche originale",
    "Original-Forschungsabbildung",
    "Figura original de investigación",
    "オリジナル研究図",
    "원본 연구 그림",
    "原始研究图示"
  ],
  "PATENT ARCHIVE": [
    "ARCHIVES DES BREVETS",
    "PATENTARCHIV",
    "ARCHIVO DE PATENTES",
    "特許アーカイブ",
    "특허 아카이브",
    "专利档案"
  ],
  "The invention registry.": [
    "Le registre des inventions.",
    "Das Erfindungsverzeichnis.",
    "El registro de invenciones.",
    "発明登録簿。",
    "발명 기록.",
    "发明登记簿。"
  ],
  "Browse documented filings, inspect original figures and open each source record. Records are grouped by their original patent filing year.": [
    "Parcourez les dépôts documentés, leurs figures originales et les dossiers sources, classés selon l’année du dépôt.",
    "Durchsuchen Sie dokumentierte Anmeldungen, Originalabbildungen und Quelldatensätze, geordnet nach dem ursprünglichen Anmeldejahr.",
    "Explore las solicitudes documentadas, sus figuras y registros originales, agrupados por año de presentación.",
    "出願記録とオリジナル図版を確認できます。各記録は出願年別に整理されています。",
    "출원 기록과 원본 그림을 살펴보세요. 기록은 최초 출원 연도별로 정리됩니다.",
    "浏览专利申请记录与原始附图，按原始申请年份分类查看。"
  ],
  "Original records": [
    "Dossiers originaux",
    "Originaldatensätze",
    "Registros originales",
    "原記録",
    "원본 기록",
    "原始记录"
  ],
  "Reset": [
    "Réinitialiser",
    "Zurücksetzen",
    "Restablecer",
    "リセット",
    "초기화",
    "重置"
  ],
  "FILED IN": [
    "DÉPOSÉ EN",
    "ANGEMELDET",
    "PRESENTADO EN",
    "出願年",
    "출원 연도",
    "申请年份"
  ],
  "All years": [
    "Toutes les années",
    "Alle Jahre",
    "Todos los años",
    "すべての年",
    "전체 연도",
    "所有年份"
  ],
  "CLICK A RECORD TO VIEW THE DOSSIER": [
    "OUVRIR UN DOSSIER POUR LE CONSULTER",
    "DATENSATZ ZUM ÖFFNEN ANKLICKEN",
    "ABRA UN REGISTRO PARA VER EL EXPEDIENTE",
    "記録を選択して詳細を表示",
    "기록을 선택해 상세 보기",
    "点击记录查看档案"
  ],
  "ORIGINAL PATENT DOSSIER": [
    "DOSSIER DE BREVET ORIGINAL",
    "ORIGINAL-PATENTAKTE",
    "EXPEDIENTE ORIGINAL DE PATENTE",
    "オリジナル特許記録",
    "원본 특허 기록",
    "原始专利档案"
  ],
  "FILED": [
    "DÉPOSÉ",
    "ANGEMELDET",
    "PRESENTADO",
    "出願",
    "출원",
    "已申请"
  ],
  "RECORD TYPE": [
    "TYPE DE DOSSIER",
    "DATENSATZTYP",
    "TIPO DE REGISTRO",
    "記録の種類",
    "기록 유형",
    "记录类型"
  ],
  "VIEW COMPLETE ORIGINAL RECORD ↗": [
    "VOIR LE DOSSIER ORIGINAL COMPLET ↗",
    "VOLLSTÄNDIGEN ORIGINALDATENSATZ ANSEHEN ↗",
    "VER REGISTRO ORIGINAL COMPLETO ↗",
    "原記録全文を見る ↗",
    "원본 전체 기록 보기 ↗",
    "查看完整原始记录 ↗"
  ],
  "Source figure unavailable.": [
    "Figure source indisponible.",
    "Quellabbildung nicht verfügbar.",
    "Figura original no disponible.",
    "原図を表示できません。",
    "원본 그림을 표시할 수 없습니다.",
    "原始附图不可用。"
  ],
  "No matching filings. Try a different title, number or record type.": [
    "Aucun dépôt trouvé. Essayez un autre titre, numéro ou type.",
    "Keine passenden Anmeldungen. Versuchen Sie einen anderen Titel, eine Nummer oder einen Typ.",
    "No hay solicitudes coincidentes. Pruebe otro título, número o tipo.",
    "該当する出願がありません。タイトル、番号、種類を変えてください。",
    "일치하는 출원이 없습니다. 제목, 번호 또는 유형을 바꿔보세요.",
    "没有匹配的申请。请更换标题、编号或类型。"
  ],
  "Show more patent records": [
    "Afficher plus de brevets",
    "Weitere Patentdatensätze anzeigen",
    "Mostrar más patentes",
    "さらに特許記録を表示",
    "특허 기록 더 보기",
    "显示更多专利记录"
  ],
  "ORIGINAL PATENT FIGURE": [
    "FIGURE ORIGINALE DU BREVET",
    "ORIGINAL-PATENTABBILDUNG",
    "FIGURA ORIGINAL DE PATENTE",
    "特許原図",
    "원본 특허 도면",
    "原始专利附图"
  ],
  "Search patent registry": [
    "Rechercher dans les brevets",
    "Patentregister durchsuchen",
    "Buscar registro de patentes",
    "特許記録を検索",
    "특허 등록부 검색",
    "搜索专利档案"
  ],
  "Search title or patent number": [
    "Rechercher un titre ou numéro",
    "Titel oder Patentnummer suchen",
    "Buscar título o número de patente",
    "タイトル・特許番号を検索",
    "제목 또는 특허 번호 검색",
    "搜索标题或专利编号"
  ],
  "Filter by filing year": [
    "Filtrer par année de dépôt",
    "Nach Anmeldejahr filtern",
    "Filtrar por año de solicitud",
    "出願年で絞り込み",
    "출원 연도 필터",
    "按申请年份筛选"
  ],
  "View original patent figure": [
    "Voir la figure originale du brevet",
    "Original-Patentabbildung ansehen",
    "Ver figura original de patente",
    "特許原図を見る",
    "원본 특허 도면 보기",
    "查看原始专利附图"
  ],
  "Close figure viewer": [
    "Fermer la figure",
    "Abbildung schließen",
    "Cerrar visor de figuras",
    "図ビューアを閉じる",
    "그림 뷰어 닫기",
    "关闭附图查看器"
  ],
  "Zoom out": [
    "Dézoomer",
    "Verkleinern",
    "Alejar",
    "縮小",
    "축소",
    "缩小"
  ],
  "Zoom in": [
    "Zoomer",
    "Vergrößern",
    "Acercar",
    "拡大",
    "확대",
    "放大"
  ],
  "Reset zoom": [
    "Réinitialiser le zoom",
    "Zoom zurücksetzen",
    "Restablecer zoom",
    "拡大率をリセット",
    "확대 초기화",
    "重置缩放"
  ],
  "DR BULJA / PRODUCT PORTFOLIO": [
    "DR BULJA / PORTEFEUILLE PRODUITS",
    "DR BULJA / PRODUKTPORTFOLIO",
    "DR BULJA / CARTERA DE PRODUCTOS",
    "DR BULJA／製品ポートフォリオ",
    "DR BULJA / 제품 포트폴리오",
    "DR BULJA／产品组合"
  ],
  "The product range": [
    "La gamme de produits",
    "Das Produktsortiment",
    "La gama de productos",
    "製品ラインアップ",
    "제품 제품군",
    "产品系列"
  ],
  "Original RF component designs and documented prototypes, presented with their source figures and technical records.": [
    "Conceptions originales de composants RF et prototypes documentés, avec figures et dossiers techniques sources.",
    "Originale HF-Komponenten und dokumentierte Prototypen mit Quellabbildungen und technischen Datensätzen.",
    "Diseños de componentes RF y prototipos documentados, con figuras y registros técnicos originales.",
    "オリジナルRF部品の設計と試作機を、原図・技術記録とともに紹介します。",
    "원본 RF 부품 설계와 문서화된 시제품을 그림 및 기술 기록과 함께 소개합니다.",
    "展示原创射频部件设计及原型，附原始图示和技术记录。"
  ],
  "All": [
    "Tous",
    "Alle",
    "Todos",
    "すべて",
    "전체",
    "全部"
  ],
  "FILTER BY DEVICE OR FREQUENCY": [
    "FILTRER PAR APPAREIL OU FRÉQUENCE",
    "NACH GERÄT ODER FREQUENZ FILTERN",
    "FILTRAR POR DISPOSITIVO O FRECUENCIA",
    "機器・周波数で絞り込み",
    "장치 또는 주파수별 필터",
    "按设备或频率筛选"
  ],
  "PRODUCT SPOTLIGHT": [
    "PRODUIT À LA UNE",
    "PRODUKT IM FOKUS",
    "PRODUCTO DESTACADO",
    "注目の製品",
    "주요 제품",
    "精选产品"
  ],
  "Explore technical record": [
    "Consulter le dossier technique",
    "Technischen Datensatz ansehen",
    "Explorar ficha técnica",
    "技術記録を見る",
    "기술 기록 살펴보기",
    "查看技术记录"
  ],
  "ORIGINAL FIGURE": [
    "FIGURE ORIGINALE",
    "ORIGINALABBILDUNG",
    "FIGURA ORIGINAL",
    "原図",
    "원본 그림",
    "原始图示"
  ],
  "View record": [
    "Voir le dossier",
    "Datensatz ansehen",
    "Ver registro",
    "記録を見る",
    "기록 보기",
    "查看记录"
  ],
  "No matching products.": [
    "Aucun produit correspondant.",
    "Keine passenden Produkte.",
    "No hay productos coincidentes.",
    "該当する製品はありません。",
    "일치하는 제품이 없습니다.",
    "没有匹配的产品。"
  ],
  "Clear filters ↗": [
    "Effacer les filtres ↗",
    "Filter zurücksetzen ↗",
    "Borrar filtros ↗",
    "絞り込み解除 ↗",
    "필터 초기화 ↗",
    "清除筛选 ↗"
  ],
  "Original Dr Bulja figure · displayed without scientific alteration": [
    "Figure originale du Dr Bulja · présentée sans modification scientifique",
    "Originalabbildung von Dr. Bulja · wissenschaftlich unverändert",
    "Figura original del Dr. Bulja · sin modificaciones científicas",
    "Dr Bulja の原図・科学的な改変なし",
    "Dr Bulja 원본 그림 · 과학적 변경 없음",
    "Dr Bulja 原图·未经科学性修改"
  ],
  "Read source article ↗": [
    "Lire l’article source ↗",
    "Quellartikel lesen ↗",
    "Leer artículo original ↗",
    "元記事を読む ↗",
    "원문 읽기 ↗",
    "阅读原始文章 ↗"
  ],
  "Filter products": [
    "Filtrer les produits",
    "Produkte filtern",
    "Filtrar productos",
    "製品の絞り込み",
    "제품 필터",
    "筛选产品"
  ],
  "Search product records": [
    "Rechercher les dossiers produits",
    "Produktdatensätze suchen",
    "Buscar registros de productos",
    "製品記録を検索",
    "제품 기록 검색",
    "搜索产品记录"
  ],
  "Search frequency or device": [
    "Rechercher une fréquence ou un appareil",
    "Frequenz oder Gerät suchen",
    "Buscar frecuencia o dispositivo",
    "周波数・機器で検索",
    "주파수 또는 장치 검색",
    "搜索频率或设备"
  ],
  "Close enlarged figure": [
    "Fermer l’image agrandie",
    "Vergrößerte Abbildung schließen",
    "Cerrar figura ampliada",
    "拡大画像を閉じる",
    "확대된 그림 닫기",
    "关闭放大图示"
  ],
  "WORKSHOP LIBRARY": [
    "BIBLIOTHÈQUE D’ATELIERS",
    "WORKSHOP-BIBLIOTHEK",
    "BIBLIOTECA DE TALLERES",
    "ワークショップ一覧",
    "워크숍 라이브러리",
    "研讨会资料库"
  ],
  "Explore the workshops.": [
    "Explorer les ateliers.",
    "Workshops entdecken.",
    "Explore los talleres.",
    "ワークショップを探る。",
    "워크숍 살펴보기.",
    "探索研讨会。"
  ],
  "Choose a topic to preview its original figure, read a short introduction and open the full workshop.": [
    "Choisissez un thème pour voir sa figure originale, son introduction et le contenu complet.",
    "Wählen Sie ein Thema, um Originalabbildung, Einführung und vollständigen Workshop zu sehen.",
    "Elija un tema para ver la figura original, una introducción y el taller completo.",
    "テーマを選択して原図・概要・全文をご覧ください。",
    "주제를 선택해 원본 그림과 소개, 전문을 확인하세요.",
    "选择主题以查看原始图示、简介和研讨会全文。"
  ],
  "SELECT A TOPIC": [
    "CHOISIR UN THÈME",
    "THEMA AUSWÄHLEN",
    "SELECCIONE UN TEMA",
    "テーマを選択",
    "주제 선택",
    "选择主题"
  ],
  "ORIGINAL TECHNICAL MATERIAL": [
    "DOCUMENT TECHNIQUE ORIGINAL",
    "ORIGINAL-TECHNIKMATERIAL",
    "MATERIAL TÉCNICO ORIGINAL",
    "オリジナル技術資料",
    "원본 기술 자료",
    "原始技术资料"
  ],
  "SESSION 01": [
    "SESSION 01",
    "SITZUNG 01",
    "SESIÓN 01",
    "セッション 01",
    "세션 01",
    "第 01 场"
  ],
  "RF DEVICES": [
    "DISPOSITIFS RF",
    "HF-BAUTEILE",
    "DISPOSITIVOS RF",
    "RF機器",
    "RF 장치",
    "射频设备"
  ],
  "VIEW FIGURE": [
    "VOIR LA FIGURE",
    "ABBILDUNG ANSEHEN",
    "VER FIGURA",
    "図を見る",
    "그림 보기",
    "查看图示"
  ],
  "Original figure is not available in this preview.": [
    "La figure d’origine n’est pas disponible dans cet aperçu.",
    "Die Originalabbildung ist in dieser Vorschau nicht verfügbar.",
    "La figura original no está disponible en esta vista previa.",
    "このプレビューでは原図を表示できません。",
    "이 미리보기에서 원본 그림을 볼 수 없습니다.",
    "此预览中无法显示原图。"
  ],
  "The article and source image are preserved at drbulja.com.": [
    "L’article et son image source sont conservés sur drbulja.com.",
    "Artikel und Originalbild sind auf drbulja.com erhalten.",
    "El artículo y la imagen original se conservan en drbulja.com.",
    "記事と原画像はdrbulja.comに保存されています。",
    "기사와 원본 이미지는 drbulja.com에 보존되어 있습니다.",
    "文章与原始图片保存在 drbulja.com。"
  ],
  "Open the original article ↗": [
    "Ouvrir l’article original ↗",
    "Originalartikel öffnen ↗",
    "Abrir artículo original ↗",
    "原文を開く ↗",
    "원문 열기 ↗",
    "打开原始文章 ↗"
  ],
  "UNALTERED SOURCE FIGURE": [
    "FIGURE SOURCE NON MODIFIÉE",
    "UNVERÄNDERTE ORIGINALABBILDUNG",
    "FIGURA ORIGINAL SIN ALTERACIONES",
    "改変されていない原図",
    "수정되지 않은 원본 그림",
    "未经修改的原始图示"
  ],
  "Read original workshop": [
    "Lire l’atelier original",
    "Original-Workshop lesen",
    "Leer el taller original",
    "元のワークショップを読む",
    "원본 워크숍 읽기",
    "阅读原始研讨会"
  ],
  "ENGINEERING IN PRACTICE": [
    "L’INGÉNIERIE EN PRATIQUE",
    "TECHNIK IN DER PRAXIS",
    "INGENIERÍA EN LA PRÁCTICA",
    "実践的な工学",
    "실무 엔지니어링",
    "工程实践"
  ],
  "From design to measurement.": [
    "De la conception à la mesure.",
    "Von Entwurf bis Messung.",
    "Del diseño a la medición.",
    "設計から測定へ。",
    "설계에서 측정까지.",
    "从设计到测量。"
  ],
  "Original workshop records and their available scientific figures.": [
    "Archives des ateliers originaux et figures scientifiques disponibles.",
    "Original-Workshop-Datensätze und verfügbare wissenschaftliche Abbildungen.",
    "Registros originales de talleres y sus figuras científicas disponibles.",
    "元のワークショップ記録と公開されている科学図版。",
    "원본 워크숍 기록과 공개된 과학 그림.",
    "原始研讨会记录及相关科学图示。"
  ],
  "DR BULJA / ORIGINAL FIGURE VIEWER": [
    "DR BULJA / VISIONNEUSE DE FIGURES ORIGINALES",
    "DR BULJA / ORIGINALABBILDUNGEN",
    "DR BULJA / VISOR DE FIGURAS ORIGINALES",
    "DR BULJA／原図ビューア",
    "DR BULJA / 원본 그림 뷰어",
    "DR BULJA／原图查看器"
  ],
  "Original scientific figure": [
    "Figure scientifique originale",
    "Wissenschaftliche Originalabbildung",
    "Figura científica original",
    "オリジナル科学図",
    "원본 과학 그림",
    "原始科学图示"
  ],
  "Workshop sessions": [
    "Sessions d’atelier",
    "Workshop-Sitzungen",
    "Sesiones de taller",
    "ワークショップセッション",
    "워크숍 세션",
    "研讨会场次"
  ],
  "Expand original workshop figure": [
    "Agrandir la figure originale de l’atelier",
    "Originalabbildung des Workshops vergrößern",
    "Ampliar figura original del taller",
    "ワークショップの原図を拡大",
    "워크숍 원본 그림 확대",
    "放大研讨会原图"
  ],
  "Original scientific figure viewer": [
    "Visionneuse de figure scientifique",
    "Betrachter für wissenschaftliche Originalabbildungen",
    "Visor de figura científica",
    "科学図ビューア",
    "과학 그림 뷰어",
    "科学图示查看器"
  ],
  "Three engineering perspectives": [
    "Trois perspectives d’ingénierie",
    "Drei technische Perspektiven",
    "Tres perspectivas de ingeniería",
    "工学の3つの視点",
    "세 가지 공학적 관점",
    "三种工程视角"
  ],
  "Selected RF and microwave solutions that bridge research innovation and practical engineering.": [
    "Des solutions RF et micro-ondes sélectionnées reliant innovation et mise en œuvre technique.",
    "Ausgewählte HF- und Mikrowellenlösungen verbinden Forschungsinnovation und praktische Technik.",
    "Soluciones RF y de microondas que conectan investigación y aplicación práctica.",
    "研究の革新と実践的工学をつなぐRF・マイクロ波ソリューションを紹介します。",
    "연구 혁신과 실무 엔지니어링을 연결하는 RF·마이크로파 솔루션을 소개합니다.",
    "精选连接研究创新与工程实践的射频和微波解决方案。"
  ],
  "Explore solution": [
    "Explorer la solution",
    "Lösung entdecken",
    "Explorar solución",
    "ソリューションを見る",
    "솔루션 살펴보기",
    "探索解决方案"
  ],
  "Applied engineering": [
    "Ingénierie appliquée",
    "Angewandte Technik",
    "Ingeniería aplicada",
    "応用工学",
    "응용 공학",
    "应用工程"
  ],
  "OVERVIEW": [
    "VUE D’ENSEMBLE",
    "ÜBERBLICK",
    "PANORAMA",
    "概要",
    "개요",
    "概览"
  ],
  "Our Expertise": [
    "Notre expertise",
    "Unsere Kompetenz",
    "Nuestra experiencia",
    "専門分野",
    "전문 분야",
    "我们的专业领域"
  ],
  "Overview": [
    "Présentation",
    "Überblick",
    "Descripción general",
    "概要",
    "개요",
    "概述"
  ],
  "Custom RF Design": [
    "Conception RF sur mesure",
    "Individuelles HF-Design",
    "Diseño RF a medida",
    "カスタムRF設計",
    "맞춤형 RF 설계",
    "定制射频设计"
  ],
  "Proven Business Impact": [
    "Impact commercial démontré",
    "Nachgewiesene Geschäftswirkung",
    "Impacto empresarial demostrado",
    "実証された事業成果",
    "입증된 사업 성과",
    "经过验证的商业影响"
  ],
  "ENGINEERING CAPABILITIES": [
    "COMPÉTENCES D’INGÉNIERIE",
    "TECHNISCHE KOMPETENZEN",
    "CAPACIDADES DE INGENIERÍA",
    "エンジニアリング能力",
    "엔지니어링 역량",
    "工程能力"
  ],
  "Specialization.": [
    "Spécialisations.",
    "Spezialisierung.",
    "Especialización.",
    "専門領域。",
    "전문 분야.",
    "专业领域。"
  ],
  "Explore original engineering services grouped by their CMS specializations. Select a field to explore the engineering work.": [
    "Découvrez les services d’ingénierie classés par spécialisation dans le CMS. Choisissez un domaine pour voir les travaux.",
    "Entdecken Sie technische Leistungen nach CMS-Fachgebiet. Wählen Sie ein Fachgebiet, um die Arbeiten zu erkunden.",
    "Descubra los servicios de ingeniería agrupados por especialidad. Seleccione un área para ver los trabajos.",
    "CMS上の専門分野別にまとめたエンジニアリングサービスをご覧ください。",
    "CMS 전문 분야별 엔지니어링 서비스를 살펴보세요. 분야를 선택해 관련 작업을 확인하세요.",
    "按 CMS 专业领域查看工程服务，选择领域了解相关成果。"
  ],
  "SPECIALIZATION": [
    "SPÉCIALISATION",
    "SPEZIALISIERUNG",
    "ESPECIALIZACIÓN",
    "専門分野",
    "전문 분야",
    "专业领域"
  ],
  "ALL SERVICES": [
    "TOUS LES SERVICES",
    "ALLE LEISTUNGEN",
    "TODOS LOS SERVICIOS",
    "すべてのサービス",
    "전체 서비스",
    "全部服务"
  ],
  "ENGINEERING PROCESS": [
    "PROCESSUS D’INGÉNIERIE",
    "TECHNISCHER ABLAUF",
    "PROCESO DE INGENIERÍA",
    "エンジニアリング工程",
    "엔지니어링 프로세스",
    "工程流程"
  ],
  "From concept to production.": [
    "Du concept à la production.",
    "Vom Konzept zur Produktion.",
    "Del concepto a la producción.",
    "構想から製造まで。",
    "기획에서 생산까지.",
    "从概念到生产。"
  ],
  "Six connected stages, from initial proposal through to production support.": [
    "Six étapes liées, de la proposition initiale au soutien à la production.",
    "Sechs Phasen von der ersten Planung bis zur Produktionsbegleitung.",
    "Seis etapas desde la propuesta inicial hasta el soporte de producción.",
    "初期提案から製造支援まで、6つの連続した工程。",
    "초기 제안부터 생산 지원까지 이어지는 6단계.",
    "从初始方案到生产支持的六个阶段。"
  ],
  "Concept Proposal": [
    "Proposition de concept",
    "Konzeptvorschlag",
    "Propuesta conceptual",
    "構想提案",
    "개념 제안",
    "概念方案"
  ],
  "Simulation & Evaluation": [
    "Simulation et évaluation",
    "Simulation und Bewertung",
    "Simulación y evaluación",
    "シミュレーション・評価",
    "시뮬레이션 및 평가",
    "仿真与评估"
  ],
  "Product Design": [
    "Conception produit",
    "Produktdesign",
    "Diseño de producto",
    "製品設計",
    "제품 설계",
    "产品设计"
  ],
  "Product Prototyping": [
    "Prototypage produit",
    "Produktprototyp",
    "Prototipado de producto",
    "試作",
    "제품 시제품 제작",
    "产品原型制作"
  ],
  "Testing & Validation": [
    "Essais et validation",
    "Test und Validierung",
    "Pruebas y validación",
    "試験・検証",
    "시험 및 검증",
    "测试与验证"
  ],
  "Production Support": [
    "Soutien à la production",
    "Produktionsunterstützung",
    "Soporte de producción",
    "生産支援",
    "생산 지원",
    "生产支持"
  ],
  "Specialization groups": [
    "Groupes de spécialisation",
    "Fachgebietsgruppen",
    "Grupos de especialización",
    "専門分野グループ",
    "전문 분야 그룹",
    "专业领域分组"
  ],
  "Researches": [
    "Recherches",
    "Forschung",
    "Investigaciones",
    "研究",
    "연구",
    "研究"
  ],
  "Products": [
    "Produits",
    "Produkte",
    "Productos",
    "製品",
    "제품",
    "产品"
  ],
  "Services": [
    "Services",
    "Dienstleistungen",
    "Servicios",
    "サービス",
    "서비스",
    "服务"
  ],
  "Solutions": [
    "Solutions",
    "Lösungen",
    "Soluciones",
    "ソリューション",
    "솔루션",
    "解决方案"
  ],
  "Tutorials": [
    "Tutoriels",
    "Anleitungen",
    "Tutoriales",
    "チュートリアル",
    "튜토리얼",
    "教程"
  ],
  "Workshops": [
    "Ateliers",
    "Workshops",
    "Talleres",
    "ワークショップ",
    "워크숍",
    "研讨会"
  ],
  "Patents": [
    "Brevets",
    "Patente",
    "Patentes",
    "特許",
    "특허",
    "专利"
  ],
  "Not listed": [
    "Non indiqué",
    "Nicht angegeben",
    "No indicado",
    "記載なし",
    "기재 없음",
    "未列出"
  ],
  "Undated": [
    "Sans date",
    "Ohne Datum",
    "Sin fecha",
    "日付なし",
    "날짜 없음",
    "未注明日期"
  ],
  "Showing": [
    "Affichage",
    "Anzeige",
    "Mostrando",
    "表示中",
    "표시 중",
    "显示"
  ],
  "Centre frequency": [
    "Fréquence centrale",
    "Mittenfrequenz",
    "Frecuencia central",
    "中心周波数",
    "중심 주파수",
    "中心频率"
  ],
  "Power splitting": [
    "Répartition de puissance",
    "Leistungsaufteilung",
    "División de potencia",
    "電力分配",
    "전력 분배",
    "功率分配"
  ],
  "Attenuation architecture": [
    "Architecture d’atténuation",
    "Dämpfungsarchitektur",
    "Arquitectura de atenuación",
    "減衰回路方式",
    "감쇠 구조",
    "衰减架构"
  ],
  "Closing image viewer": [
    "Fermer l’image",
    "Bildansicht schließen",
    "Cerrar visor de imágenes",
    "画像ビューアを閉じる",
    "이미지 뷰어 닫기",
    "关闭图像查看器"
  ],
  "Open navigation": ["Ouvrir la navigation", "Navigation öffnen", "Abrir navegación", "ナビゲーションを開く", "탐색 메뉴 열기", "打开导航"],
  "Close navigation": ["Fermer la navigation", "Navigation schließen", "Cerrar navegación", "ナビゲーションを閉じる", "탐색 메뉴 닫기", "关闭导航"],
  "Open site navigation": ["Ouvrir le menu du site", "Website-Navigation öffnen", "Abrir menú del sitio", "サイトメニューを開く", "사이트 탐색 열기", "打开网站导航"],
  "Close site navigation": ["Fermer le menu du site", "Website-Navigation schließen", "Cerrar menú del sitio", "サイトメニューを閉じる", "사이트 탐색 닫기", "关闭网站导航"],
  "Open menu": ["Ouvrir le menu", "Menü öffnen", "Abrir menú", "メニューを開く", "메뉴 열기", "打开菜单"],
  "Close menu": ["Fermer le menu", "Menü schließen", "Cerrar menú", "メニューを閉じる", "메뉴 닫기", "关闭菜单"],
  "Original patent figure": ["Figure originale du brevet", "Originale Patentabbildung", "Figura original de la patente", "特許の原図", "특허 원본 그림", "专利原始图示"],
  "Original workshop image": ["Image originale de l’atelier", "Originalabbildung des Workshops", "Imagen original del taller", "ワークショップの元画像", "워크숍 원본 이미지", "研讨会原始图片"],
  "Original figure from Dr Bulja": ["Figure originale du Dr Bulja", "Originalabbildung von Dr. Bulja", "Figura original del Dr. Bulja", "Bulja博士の原図", "Bulja 박사의 원본 그림", "Bulja 博士的原始图示"],
  "WORKSHOP": ["ATELIER", "WORKSHOP", "TALLER", "ワークショップ", "워크숍", "研讨会"],
  "SESSION": ["SÉANCE", "SITZUNG", "SESIÓN", "セッション", "세션", "场次"],
  "research": ["recherche", "Forschung", "investigación", "研究", "연구", "研究"],
  "record": ["entrée", "Eintrag", "registro", "件", "건", "条"],
  "records": ["entrées", "Einträge", "registros", "件", "건", "条"],
  "in the research archive": ["dans les archives de recherche", "im Forschungsarchiv", "en el archivo de investigación", "研究アーカイブ内", "연구 아카이브에서", "在研究档案中"],
  "No records": ["Aucune entrée", "Keine Einträge", "Sin registros", "該当する記録はありません", "기록 없음", "无记录"],
  "of": ["sur", "von", "de", "／", "중", "／"],
  "matching patent records": ["dossiers de brevet correspondants", "passenden Patentunterlagen", "registros de patentes coincidentes", "件の一致する特許記録", "일치하는 특허 기록", "条匹配的专利记录"],
  "product": ["produit", "Produkt", "producto", "製品", "제품", "件产品"],
  "products": ["produits", "Produkte", "productos", "製品", "제품", "件产品"],
  "original records": ["entrées originales", "Originaleinträgen", "registros originales", "元の記録", "원본 기록", "条原始记录"],
  "Original figure unavailable in this preview · Open source article ↗": ["Figure indisponible dans cet aperçu · Ouvrir l’article source ↗", "Originalabbildung in dieser Vorschau nicht verfügbar · Originalartikel öffnen ↗", "Figura original no disponible en esta vista · Abrir artículo original ↗", "プレビューで原図を表示できません · 元の記事を開く ↗", "미리 보기에서 원본 그림을 표시할 수 없습니다 · 원문 열기 ↗", "此预览无法显示原始图示 · 打开原文 ↗"],
  "Open original article to inspect its scientific figures": ["Ouvrir l’article original pour examiner les figures scientifiques", "Originalartikel öffnen, um die wissenschaftlichen Abbildungen anzusehen", "Abrir el artículo original para consultar sus figuras científicas", "科学図版を確認するには元の記事を開いてください", "과학 그림을 확인하려면 원문을 여세요", "打开原文查看科学图示"],
  "Original image did not load; open the source article": ["L’image originale n’a pas pu charger ; ouvrez l’article source", "Originalbild konnte nicht geladen werden; Originalartikel öffnen", "No se cargó la imagen original; abra el artículo fuente", "元画像を読み込めません。元の記事を開いてください", "원본 이미지를 불러올 수 없습니다. 원문을 여세요", "原始图片加载失败；请打开原文"],
  "FIELD NOTE": ["NOTE TECHNIQUE", "PRAXISNOTIZ", "NOTA TÉCNICA", "技術ノート", "기술 노트", "技术笔记"],
  "ENGINEERING": ["INGÉNIERIE", "TECHNIK", "INGENIERÍA", "エンジニアリング", "엔지니어링", "工程技术"],
  "SERVICES": ["SERVICES", "DIENSTLEISTUNGEN", "SERVICIOS", "サービス", "서비스", "服务"],
  "FIELDS": ["DOMAINES", "FACHGEBIETE", "ÁREAS", "分野", "분야", "领域"],
  "Enlarge image for": ["Agrandir l’image de", "Bild vergrößern:", "Ampliar imagen de", "画像を拡大：", "이미지 확대:", "放大图片："],
  "DOSSIERS": ["DOSSIERS", "AKTEN", "EXPEDIENTES", "資料", "문서", "档案"],
  "Filed": ["Déposé le", "Angemeldet am", "Presentada el", "出願日", "출원일", "申请于"],
  "Filing date unavailable": ["Date de dépôt indisponible", "Anmeldedatum nicht verfügbar", "Fecha de solicitud no disponible", "出願日は不明", "출원일 정보 없음", "申请日期未知"],
  "PATENT RECORD": ["DOSSIER DE BREVET", "PATENTUNTERLAGE", "REGISTRO DE PATENTE", "特許記録", "특허 기록", "专利记录"],
  "PUBLICATION NO.": ["N° DE PUBLICATION", "VERÖFFENTLICHUNGSNR.", "N.º DE PUBLICACIÓN", "公開番号", "공개 번호", "公开号"],
  "PATENT NO.": ["N° DE BREVET", "PATENTNR.", "N.º DE PATENTE", "特許番号", "특허 번호", "专利号"],
  "View original patent figure:": ["Voir la figure originale du brevet :", "Originale Patentabbildung anzeigen:", "Ver figura original de la patente:", "特許の原図を見る：", "특허 원본 그림 보기:", "查看专利原始图示："],
  "Enlarge original figure:": ["Agrandir la figure originale :", "Originalabbildung vergrößern:", "Ampliar figura original:", "原図を拡大：", "원본 그림 확대:", "放大原始图示："],
  "Enlarge original scientific figure for": ["Agrandir la figure scientifique originale de", "Originale wissenschaftliche Abbildung vergrößern:", "Ampliar figura científica original de", "科学図版を拡大：", "원본 과학 그림 확대:", "放大原始科学图示："],
  "ORIGINAL SESSIONS": ["SÉANCES ORIGINALES", "ORIGINALSITZUNGEN", "SESIONES ORIGINALES", "元のセッション", "원본 세션", "原始场次"],
  "Scientific research, publications and technical studies in RF, microwave and wireless engineering.": ["Recherches scientifiques, publications et études techniques en RF, micro-ondes et communications sans fil.", "Wissenschaftliche Forschung, Publikationen und technische Studien zur HF-, Mikrowellen- und Funktechnik.", "Investigación científica, publicaciones y estudios técnicos en ingeniería de RF, microondas y comunicaciones inalámbricas.", "RF・マイクロ波・無線工学に関する科学研究、論文、技術研究。", "RF, 마이크로파 및 무선 공학에 관한 과학 연구, 논문 및 기술 연구.", "射频、微波及无线工程领域的科学研究、出版物和技术研究。"],
  "Documented RF, microwave and wireless inventions.": ["Inventions documentées en RF, micro-ondes et communications sans fil.", "Dokumentierte Erfindungen in der HF-, Mikrowellen- und Funktechnik.", "Invenciones documentadas en RF, microondas y comunicaciones inalámbricas.", "記録されたRF・マイクロ波・無線技術の発明。", "기록된 RF, 마이크로파 및 무선 기술 발명.", "有文献记录的射频、微波和无线技术发明。"],
  "Technical workshops and practical insights in RF, microwave and wireless engineering.": ["Ateliers techniques et éclairages pratiques en RF, micro-ondes et communications sans fil.", "Technische Workshops und praktische Einblicke in die HF-, Mikrowellen- und Funktechnik.", "Talleres técnicos y conocimientos prácticos sobre ingeniería de RF, microondas y comunicaciones inalámbricas.", "RF・マイクロ波・無線工学の技術ワークショップと実践的な知見。", "RF, 마이크로파 및 무선 공학 기술 워크숍과 실무 지식.", "射频、微波和无线工程技术研讨会与实践见解。"],
  "Practical RF and microwave engineering, explored through original design guides.": ["L’ingénierie RF et micro-ondes en pratique, à travers des guides de conception originaux.", "Praxisnahe HF- und Mikrowellentechnik anhand eigener Entwurfsleitfäden.", "Ingeniería práctica de RF y microondas a través de guías de diseño originales.", "独自の設計ガイドを通して、RF・マイクロ波工学の実践を学ぶ。", "독창적인 설계 가이드를 통해 RF 및 마이크로파 공학의 실무를 살펴봅니다.", "通过原创设计指南探索实用的射频和微波工程。"],
  "Applied RF and microwave solutions that translate research concepts into practical engineering outcomes.": ["Solutions RF et micro-ondes appliquées qui transforment les concepts de recherche en résultats d’ingénierie concrets.", "Angewandte HF- und Mikrowellenlösungen, die Forschungskonzepte in praktische technische Ergebnisse überführen.", "Soluciones aplicadas de RF y microondas que convierten conceptos de investigación en resultados prácticos de ingeniería.", "研究の概念を実際の工学成果へとつなげるRF・マイクロ波応用ソリューション。", "연구 개념을 실질적인 공학 성과로 전환하는 RF 및 마이크로파 응용 솔루션.", "将研究概念转化为实际工程成果的射频和微波应用解决方案。"],
  "RF and microwave solutions, prototypes and technology developments.": ["Solutions, prototypes et développements technologiques RF et micro-ondes.", "HF- und Mikrowellenlösungen, Prototypen und Technologieentwicklungen.", "Soluciones, prototipos y desarrollos tecnológicos de RF y microondas.", "RF・マイクロ波のソリューション、試作品、技術開発。", "RF 및 마이크로파 솔루션, 시제품 및 기술 개발.", "射频与微波解决方案、原型及技术开发。"],
  "Research, design and consulting in RF, microwave and wireless technologies.": ["Recherche, conception et conseil en technologies RF, micro-ondes et sans fil.", "Forschung, Entwicklung und Beratung in der HF-, Mikrowellen- und Funktechnik.", "Investigación, diseño y consultoría en tecnologías de RF, microondas e inalámbricas.", "RF・マイクロ波・無線技術の研究、設計、コンサルティング。", "RF, 마이크로파 및 무선 기술 연구, 설계 및 컨설팅.", "射频、微波及无线技术的研究、设计和咨询。"],
  "Application": ["Demande", "Anmeldung", "Solicitud", "出願", "출원", "申请"],
  "Grant": ["Brevet délivré", "Erteilung", "Concesión", "特許付与", "등록", "授权"],
  "Back to top": ["Retour en haut", "Nach oben", "Volver arriba", "ページ上部へ", "맨 위로", "返回顶部"],
  "Admin": ["Administration", "Verwaltung", "Administración", "管理", "관리", "管理"],
  "View / Download original PDF": ["Voir / télécharger le PDF original", "Original-PDF ansehen / herunterladen", "Ver / descargar el PDF original", "元のPDFを表示・ダウンロード", "원본 PDF 보기 / 다운로드", "查看 / 下载原始 PDF"],
  "Main features": ["Caractéristiques principales", "Hauptmerkmale", "Características principales", "主な特徴", "주요 특징", "主要特点"],
  "Resources": ["Ressources", "Ressourcen", "Recursos", "資料", "자료", "资源"],
  "Resource": ["Ressource", "Ressource", "Recurso", "資料", "자료", "资源"],
  "Dr Bulja on Facebook": ["Dr Bulja sur Facebook", "Dr Bulja auf Facebook", "Dr Bulja en Facebook", "Dr Bulja の Facebook", "Dr Bulja의 Facebook", "Dr Bulja 的 Facebook"],
  "Dr Bulja on X": ["Dr Bulja sur X", "Dr Bulja auf X", "Dr Bulja en X", "Dr Bulja の X", "Dr Bulja의 X", "Dr Bulja 的 X"],
  "Dr Bulja on LinkedIn": ["Dr Bulja sur LinkedIn", "Dr Bulja auf LinkedIn", "Dr Bulja en LinkedIn", "Dr Bulja の LinkedIn", "Dr Bulja의 LinkedIn", "Dr Bulja 的 LinkedIn"],
  "Explore": ["Explorer", "Entdecken", "Explorar", "探す", "살펴보기", "探索"],
  "input": ["entrée", "Eingang", "entrada", "入力", "입력", "输入"],
  "outputs": ["sorties", "Ausgänge", "salidas", "出力", "출력", "输出"],
  "RESEARCH": ["RECHERCHE", "FORSCHUNG", "INVESTIGACIÓN", "研究", "연구", "研究"],
} as const;
const indexes: Record<Exclude<SiteLocale,"en">,number> = {fr:0,de:1,es:2,ja:3,ko:4,"zh-CN":5};
export function approvedUi(locale:SiteLocale, english:string):string {
 if(locale==="en") return english;
 const variants=translations[english];
 if(!variants) throw new Error(`Missing approved UI translation for ${locale}: ${english}`);
 return variants[indexes[locale]];
}

/** Small serialized dictionary used by approved page interactions in public/site.js. */
export function approvedUiScriptDictionary(locale: SiteLocale): Record<string,string> {
 const keys = ["Open navigation", "Close navigation", "Open site navigation", "Close site navigation", "Open menu", "Close menu", "Original patent figure", "Original workshop image", "Original figure from Dr Bulja", "WORKSHOP", "SESSION", "research", "record", "records", "in the research archive", "No records", "of", "matching patent records", "product", "products", "original records", "Original figure unavailable in this preview · Open source article ↗", "Open original article to inspect its scientific figures", "Original image did not load; open the source article", "FIELD NOTE", "ENGINEERING", "SERVICES", "FIELDS", "Undated", "Enlarge image for", "Original technical figure", "Original scientific figure", "Showing"] as const;
 return Object.fromEntries(keys.map(key=>[key,approvedUi(locale,key)]));
}
