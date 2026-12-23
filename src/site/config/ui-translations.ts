import type { SiteMessages } from "./messages";
import type { SiteLocale } from "./locale";

/** Fixed presentation vocabulary; scientific text and marketing copy remain CMS-owned. */
const keys = {
 common: "untitled",
 shell: "skip home openMenu contact primary footer searchPlaceholder language",
 posts: "eyebrow title description topicsNavigation all empty firstPage nextPage pagination breadcrumbs author published readingTime readingTimeUnit category tags inThisPost tocLabel readNext latestPosts comments download",
 products: "eyebrow title description typesNavigation all empty firstPage nextPage pagination breadcrumbs type tags viewDetails imageViewer lightboxClose lightboxPrevious lightboxNext inThisProduct tocLabel viewAll galleryTitle discoverMore relatedProducts download",
 pages: "breadcrumbs inThisPage tocLabel",
 taxonomy: "all posts products firstPage nextPage",
 category: "kind itemSingular itemPlural empty pagination",
 tag: "kind itemSingular itemPlural empty postPagination productPagination",
 type: "kind itemSingular itemPlural empty pagination navigation",
 search: "title description summary placeholder submit untitled hint",
 collections: "posts pages products",
 home: "heroTitle viewSolutions readKnowledge productsEyebrow productsTitle productsSummary allSolutions aboutEyebrow learnMore postsEyebrow postsTitle postsSummary allPosts featuredPosts openPost exploreEyebrow exploreTitle exploreSummary taxonomyNavigation categoriesTab typesTab tagsTab",
 notFound: "title summary home",
} as const;

type TranslatedLocale = Extract<SiteLocale,"fr"|"de"|"es"|"ja"|"ko">;
type Pack = Record<keyof typeof keys,string>;

// Delimiter separates fields in the exact sequence defined above. Runtime
// validation rejects missing entries: English is never silently shown as a
// purportedly complete translation of fixed interface text.
const packs: Record<TranslatedLocale, Pack> = {
 fr: {
  common: "Sans titre",
  shell: "Aller au contenu|Accueil|Ouvrir le menu|Contact|Navigation principale|Navigation de pied de page|Rechercher…|Langue",
  posts: "Analyses|Articles|Articles, guides et points de vue classés par thème.|Thèmes des articles|Tout|Aucun article pour le moment.|Première page|Page suivante|Pagination des articles|Fil d’Ariane des articles|Auteur|Date|Temps de lecture|min|Sujet|Mots-clés|Dans cet article|Sommaire de l’article|Lire ensuite|Derniers articles|Commentaires|Télécharger",
  products: "Solutions|Produits|Découvrez les produits et les solutions techniques.|Types de produits|Tout|Aucun produit pour le moment.|Première page|Page suivante|Pagination des produits|Fil d’Ariane des produits|Type|Mots-clés|Voir les détails|Visionneuse d’images|Fermer|Image précédente|Image suivante|Dans ce produit|Sommaire du produit|Voir tous les produits|Images du produit|Découvrir davantage|Produits associés|Télécharger",
  pages: "Fil d’Ariane|Sur cette page|Sommaire de la page",
  taxonomy: "Tout|Articles|Produits|Première page|Page suivante",
  category: "Catégorie|article|articles|Aucun article dans cette catégorie.|Pagination par catégorie",
  tag: "Mot-clé|élément|éléments|Aucun contenu pour ce mot-clé.|Pagination des articles par mot-clé|Pagination des produits par mot-clé",
  type: "Type|produit|produits|Aucun produit de ce type.|Pagination par type de produit|Types de produits",
  search: "Recherche|Rechercher dans le site|Rechercher parmi les articles, pages et produits.|Saisir des mots-clés…|Rechercher|Sans titre|Saisissez des mots-clés pour commencer.",
  collections: "Articles|Pages|Produits",
  home: "Recherche scientifique, contenu et technologies RF.|Voir les solutions|Lire les analyses|Solutions|Explorer les domaines de compétence.|Découvrez les technologies, les travaux et les ressources présentés sur ce site.|Voir toutes les solutions|À propos|En savoir plus|Analyses|Recherche et ingénierie RF.|Les publications sont issues du système éditorial avec leurs métadonnées.|Voir tous les articles|Articles sélectionnés|Ouvrir l’article|Explorer|Découvrir les contenus par thème.|Parcourez les articles, produits et mots-clés.|Classification des contenus|Thèmes|Types de produits|Mots-clés",
  notFound: "Page introuvable|Cette adresse n’existe pas ou le contenu a été déplacé.|Retour à l’accueil",
 },
 de: {
  common: "Ohne Titel",
  shell: "Zum Inhalt springen|Startseite|Menü öffnen|Kontakt|Hauptnavigation|Fußzeilennavigation|Suchen…|Sprache",
  posts: "Einblicke|Beiträge|Artikel, Anleitungen und Perspektiven nach Themen geordnet.|Beitragsthemen|Alle|Noch keine Beiträge vorhanden.|Erste Seite|Nächste Seite|Beitragsseiten|Brotkrumennavigation für Beiträge|Autor|Datum|Lesezeit|Min.|Thema|Schlagwörter|In diesem Beitrag|Inhaltsverzeichnis|Weiterlesen|Neueste Beiträge|Kommentare|Herunterladen",
  products: "Lösungen|Produkte|Entdecken Sie Produkte und technische Lösungen.|Produkttypen|Alle|Noch keine Produkte vorhanden.|Erste Seite|Nächste Seite|Produktseiten|Brotkrumennavigation für Produkte|Typ|Schlagwörter|Details anzeigen|Produktbildansicht|Schließen|Vorheriges Bild|Nächstes Bild|In diesem Produkt|Produktinhaltsverzeichnis|Alle Produkte anzeigen|Produktbilder|Mehr entdecken|Ähnliche Produkte|Herunterladen",
  pages: "Brotkrumennavigation|Auf dieser Seite|Seiteninhaltsverzeichnis",
  taxonomy: "Alle|Beiträge|Produkte|Erste Seite|Nächste Seite",
  category: "Kategorie|Beitrag|Beiträge|Keine Beiträge in dieser Kategorie.|Kategorie-Paginierung",
  tag: "Schlagwort|Eintrag|Einträge|Keine Inhalte zu diesem Schlagwort.|Beiträge nach Schlagwort|Produkte nach Schlagwort",
  type: "Typ|Produkt|Produkte|Keine Produkte dieses Typs.|Produkttyp-Paginierung|Produkttypen",
  search: "Suche|Website-Inhalte durchsuchen|Beiträge, Seiten und Produkte durchsuchen.|Suchbegriff eingeben…|Suchen|Ohne Titel|Geben Sie einen Suchbegriff ein.",
  collections: "Beiträge|Seiten|Produkte",
  home: "Wissenschaftliche Forschung, Inhalte und HF-Technologien.|Lösungen ansehen|Fachbeiträge lesen|Lösungen|Entdecken Sie unsere Kompetenzen.|Erkunden Sie die hier veröffentlichten Technologien, Arbeiten und Ressourcen.|Alle Lösungen anzeigen|Über uns|Mehr erfahren|Einblicke|HF-Forschung und Ingenieurwesen.|Veröffentlichungen stammen mit Metadaten aus dem Redaktionssystem.|Alle Beiträge anzeigen|Ausgewählte Beiträge|Beitrag öffnen|Entdecken|Inhalte nach Themen finden.|Durchsuchen Sie Beiträge, Produkte und Schlagwörter.|Inhaltsklassifizierung|Themen|Produkttypen|Schlagwörter",
  notFound: "Seite nicht gefunden|Diese Adresse existiert nicht oder der Inhalt wurde verschoben.|Zur Startseite",
 },
 es: {
  common: "Sin título",
  shell: "Saltar al contenido|Inicio|Abrir menú|Contacto|Navegación principal|Navegación del pie de página|Buscar…|Idioma",
  posts: "Conocimientos|Artículos|Artículos, guías y perspectivas organizados por tema.|Temas de artículos|Todos|Todavía no hay artículos.|Primera página|Página siguiente|Paginación de artículos|Ruta de navegación de artículos|Autor|Fecha|Tiempo de lectura|min|Tema|Etiquetas|En este artículo|Índice del artículo|Leer a continuación|Últimos artículos|Comentarios|Descargar",
  products: "Soluciones|Productos|Explore productos y soluciones técnicas.|Tipos de productos|Todos|Todavía no hay productos.|Primera página|Página siguiente|Paginación de productos|Ruta de navegación de productos|Tipo|Etiquetas|Ver detalles|Visor de imágenes|Cerrar|Imagen anterior|Imagen siguiente|En este producto|Índice del producto|Ver todos los productos|Imágenes del producto|Descubrir más|Productos relacionados|Descargar",
  pages: "Ruta de navegación|En esta página|Índice de la página",
  taxonomy: "Todos|Artículos|Productos|Primera página|Página siguiente",
  category: "Categoría|artículo|artículos|No hay artículos en esta categoría.|Paginación por categoría",
  tag: "Etiqueta|elemento|elementos|No hay contenido con esta etiqueta.|Artículos por etiqueta|Productos por etiqueta",
  type: "Tipo|producto|productos|No hay productos de este tipo.|Paginación por tipo|Tipos de productos",
  search: "Buscar|Buscar contenido del sitio|Busque entre artículos, páginas y productos.|Introduzca palabras clave…|Buscar|Sin título|Introduzca palabras clave para empezar.",
  collections: "Artículos|Páginas|Productos",
  home: "Investigación científica, contenido y tecnologías de RF.|Ver soluciones|Leer artículos|Soluciones|Explore las áreas de experiencia.|Descubra las tecnologías, investigaciones y recursos publicados aquí.|Ver todas las soluciones|Acerca de|Saber más|Conocimientos|Investigación e ingeniería de RF.|Las publicaciones proceden del sistema de contenidos con sus metadatos.|Ver todos los artículos|Artículos destacados|Abrir artículo|Explorar|Encontrar contenido por temas.|Explore artículos, productos y etiquetas.|Clasificación de contenido|Temas|Tipos de productos|Etiquetas",
  notFound: "Página no encontrada|La dirección no existe o el contenido ha cambiado de ubicación.|Volver al inicio",
 },
 ja: {
  common: "無題",
  shell: "本文へ移動|ホーム|メニューを開く|お問い合わせ|メインナビゲーション|フッターナビゲーション|検索…|言語",
  posts: "研究情報|記事|テーマ別に整理された記事、ガイド、解説をご覧ください。|記事のテーマ|すべて|記事はまだありません。|最初のページ|次のページ|記事のページ送り|記事のパンくずリスト|著者|日付|読了時間|分|テーマ|タグ|この記事の内容|記事の目次|次の記事|最新記事|コメント|ダウンロード",
  products: "ソリューション|製品|製品と技術的なソリューションをご覧ください。|製品の種類|すべて|製品はまだありません。|最初のページ|次のページ|製品のページ送り|製品のパンくずリスト|種類|タグ|詳細を見る|製品画像ビューア|閉じる|前の画像|次の画像|製品の内容|製品の目次|すべての製品|製品画像|さらに見る|関連製品|ダウンロード",
  pages: "パンくずリスト|このページの内容|ページの目次",
  taxonomy: "すべて|記事|製品|最初のページ|次のページ",
  category: "カテゴリー|記事|記事|このカテゴリーにはまだ記事がありません。|カテゴリー別のページ送り",
  tag: "タグ|項目|項目|このタグのコンテンツはありません。|タグ別記事のページ送り|タグ別製品のページ送り",
  type: "種類|製品|製品|この種類の製品はありません。|製品種類別のページ送り|製品の種類",
  search: "検索|サイト内検索|記事、ページ、製品を検索します。|キーワードを入力…|検索|無題|キーワードを入力してください。",
  collections: "記事|ページ|製品",
  home: "科学研究、コンテンツ、RF技術。|ソリューションを見る|研究情報を読む|ソリューション|専門分野を探る。|公開された技術、研究成果、資料をご覧ください。|すべてのソリューション|概要|詳しく見る|研究情報|RF研究とエンジニアリング。|記事はメタデータとともにCMSから提供されます。|すべての記事|注目の記事|記事を開く|探す|テーマからコンテンツを探す。|記事、製品、タグを参照できます。|コンテンツの分類|テーマ|製品の種類|タグ",
  notFound: "ページが見つかりません|指定したアドレスは存在しないか、コンテンツが移動しました。|ホームに戻る",
 },
 ko: {
  common: "제목 없음",
  shell: "본문으로 건너뛰기|홈|메뉴 열기|문의|기본 탐색|바닥글 탐색|검색…|언어",
  posts: "연구 정보|게시글|주제별로 정리된 글과 안내 및 견해를 확인하세요.|게시글 주제|전체|아직 게시글이 없습니다.|첫 페이지|다음 페이지|게시글 페이지 탐색|게시글 이동 경로|작성자|날짜|읽는 시간|분|주제|태그|이 글의 내용|게시글 목차|다음 글 읽기|최신 게시글|댓글|다운로드",
  products: "솔루션|제품|제품과 기술 솔루션을 살펴보세요.|제품 유형|전체|아직 제품이 없습니다.|첫 페이지|다음 페이지|제품 페이지 탐색|제품 이동 경로|유형|태그|자세히 보기|제품 이미지 뷰어|닫기|이전 이미지|다음 이미지|제품 내용|제품 목차|모든 제품 보기|제품 이미지|더 알아보기|관련 제품|다운로드",
  pages: "이동 경로|이 페이지에서|페이지 목차",
  taxonomy: "전체|게시글|제품|첫 페이지|다음 페이지",
  category: "카테고리|게시글|게시글|이 카테고리에 게시글이 없습니다.|카테고리별 페이지 탐색",
  tag: "태그|항목|항목|이 태그의 콘텐츠가 없습니다.|태그별 게시글|태그별 제품",
  type: "유형|제품|제품|이 유형의 제품이 없습니다.|제품 유형별 페이지 탐색|제품 유형",
  search: "검색|사이트 콘텐츠 검색|게시글, 페이지, 제품을 검색합니다.|검색어 입력…|검색|제목 없음|검색어를 입력해 주세요.",
  collections: "게시글|페이지|제품",
  home: "과학 연구, 콘텐츠 및 RF 기술.|솔루션 보기|연구 정보 읽기|솔루션|전문 분야 알아보기.|게시된 기술, 연구 결과 및 자료를 살펴보세요.|모든 솔루션 보기|소개|자세히 알아보기|연구 정보|RF 연구 및 엔지니어링.|게시글은 메타데이터와 함께 CMS에서 제공됩니다.|모든 게시글 보기|주요 게시글|게시글 열기|탐색|주제별 콘텐츠 찾기.|게시글, 제품 및 태그를 살펴보세요.|콘텐츠 분류|주제|제품 유형|태그",
  notFound: "페이지를 찾을 수 없습니다|주소가 존재하지 않거나 콘텐츠가 이동되었습니다.|홈으로 돌아가기",
 },
};

function fields<T extends object>(source: T, keyString: string, delimited: string, group: string): T {
 const fieldNames=keyString.split(" ");
 const values=delimited.split("|");
 if (fieldNames.length!==values.length || values.some(value=>!value.trim())) throw new Error(`i18n ${group}: required translations missing (${fieldNames.length} expected, ${values.length} supplied)`);
 return {...source, ...Object.fromEntries(fieldNames.map((key,i)=>[key,values[i]]))};
}

export function translateSiteMessages(locale: TranslatedLocale, base: SiteMessages): SiteMessages {
 const pack=packs[locale];
 const section=<T extends object>(value:T, key:keyof typeof keys) => fields(value, keys[key],pack[key],`${locale}.${key}`);
 const taxonomy = base.taxonomy;
 const localized = {
   ...base,
   common: section(base.common,"common"),
   shell: section(base.shell,"shell"),
   posts: section(base.posts,"posts"),
   products: section(base.products,"products"),
   pages: section(base.pages,"pages"),
   taxonomy: {
     ...section(taxonomy,"taxonomy"),
     category: section(taxonomy.category,"category"),
     tag: section(taxonomy.tag,"tag"),
     type: section(taxonomy.type,"type"),
   },
   search: {...section(base.search,"search"),collections:section(base.search.collections,"collections")},
   home: section(base.home,"home"),
   notFound: section(base.notFound,"notFound"),
 } as SiteMessages;
 const kind=localized.taxonomy;
 kind.category.title=(label)=>`${label} — ${localized.posts.title}`;
 kind.category.description=(label)=>`${localized.posts.title}: ${label}`;
 kind.tag.title=(label)=>`${label} — ${kind.tag.kind}`;
 kind.tag.description=(label)=>`${kind.tag.kind}: ${label}`;
 kind.type.title=(label)=>`${label} — ${localized.products.title}`;
 kind.type.description=(label)=>`${localized.products.title}: ${label}`;
 localized.search.titleWithQuery=(query)=>`${localized.search.title}: ${query}`;
 localized.search.noResults=(query)=>`${localized.search.title}: “${query}” — 0`;
 localized.search.results=(count,query)=>`${localized.search.title}: “${query}” — ${count}`;
 localized.products.openLargeImage=(title)=>`${localized.products.imageViewer}: ${title}`;
 return localized;
}
