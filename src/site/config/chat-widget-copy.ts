import type { SiteLocale } from "./locale";
/** Presentation strings only; research answers are verified separately by the chatbot. */
const translations: Record<string, readonly [string,string,string,string,string,string]> = {
  "I agree to conversation storage for support and analytics (30 days after last activity). AI providers process messages. Do not share confidential information.": [
    "J’accepte la conservation des conversations pour l’assistance et l’analyse (30 jours après la dernière activité). Les fournisseurs d’IA traitent les messages. Ne partagez pas d’informations confidentielles.",
    "Ich stimme der Speicherung für Support und Analyse zu (30 Tage nach der letzten Aktivität). KI-Anbieter verarbeiten Nachrichten. Teilen Sie keine vertraulichen Informationen.",
    "Acepto el almacenamiento de conversaciones para soporte y análisis (30 días desde la última actividad). Los proveedores de IA procesan los mensajes. No comparta información confidencial.",
    "サポートと分析のための会話保存（最終利用から30日間）に同意します。AI提供者がメッセージを処理します。機密情報を共有しないでください。",
    "지원 및 분석을 위한 대화 저장(마지막 활동 후 30일)에 동의합니다. AI 제공업체가 메시지를 처리합니다. 기밀 정보를 공유하지 마세요.",
    "我同意为支持和分析保存对话（最后一次活动后30天）。AI提供商会处理消息。请勿分享机密信息。"
  ],
  "Ask Dr Bulja": [
    "Interroger Dr Bulja",
    "Dr. Bulja fragen",
    "Preguntar al Dr. Bulja",
    "Dr Bulja に質問",
    "Dr Bulja에게 질문",
    "咨询 Dr Bulja"
  ],
  "Dr Bulja AI Assistant": [
    "Assistant IA Dr Bulja",
    "Dr Bulja KI-Assistent",
    "Asistente IA del Dr. Bulja",
    "Dr Bulja AIアシスタント",
    "Dr Bulja AI 도우미",
    "Dr Bulja AI 助手"
  ],
  "Open Dr Bulja AI Assistant": [
    "Ouvrir l’assistant IA",
    "KI-Assistent öffnen",
    "Abrir asistente IA",
    "AIアシスタントを開く",
    "AI 도우미 열기",
    "打开 AI 助手"
  ],
  "Research & Engineering Support": [
    "Aide à la recherche et à l’ingénierie",
    "Forschungs- und Technikunterstützung",
    "Apoyo en investigación e ingeniería",
    "研究・工学サポート",
    "연구 및 엔지니어링 지원",
    "研究与工程支持"
  ],
  "Minimize chat": [
    "Réduire le chat",
    "Chat minimieren",
    "Minimizar chat",
    "チャットを最小化",
    "채팅 최소화",
    "最小化聊天"
  ],
  "Close chat": [
    "Fermer le chat",
    "Chat schließen",
    "Cerrar chat",
    "チャットを閉じる",
    "채팅 닫기",
    "关闭聊天"
  ],
  "How can I help you?": [
    "Comment puis-je vous aider ?",
    "Wie kann ich helfen?",
    "¿Cómo puedo ayudarle?",
    "どのようなご質問ですか？",
    "무엇을 도와드릴까요?",
    "有什么可以帮您？"
  ],
  "Ask about Dr Bulja's research, technical publications and RF engineering services.": [
    "Posez vos questions sur les recherches, publications et services d’ingénierie RF du Dr Bulja.",
    "Fragen Sie nach Forschung, Fachpublikationen und HF-Dienstleistungen von Dr. Bulja.",
    "Pregunte por las investigaciones, publicaciones y servicios de ingeniería RF del Dr. Bulja.",
    "Dr Buljaの研究・技術論文・RFエンジニアリングサービスについてご質問ください。",
    "Dr Bulja의 연구·기술 논문·RF 엔지니어링 서비스에 대해 질문하세요.",
    "欢迎咨询 Dr Bulja 的研究、技术论文及射频工程服务。"
  ],
  "The assistant is not available yet. You can explore our published research and services in the meantime.": [
    "L’assistant n’est pas encore disponible. Consultez les recherches et services publiés.",
    "Der Assistent ist derzeit nicht verfügbar. Entdecken Sie unsere Forschung und Dienstleistungen.",
    "El asistente aún no está disponible. Puede consultar nuestras investigaciones y servicios.",
    "アシスタントは現在利用できません。公開済みの研究・サービスをご覧ください。",
    "도우미를 현재 사용할 수 없습니다. 게시된 연구와 서비스를 확인하세요.",
    "助手暂不可用。您可以先浏览已发布的研究和服务。"
  ],
  "Admin Preview · Scientific RAG D1. Public chat remains unavailable.": [
    "Aperçu Admin · RAG scientifique D1. Chat public indisponible.",
    "Admin-Vorschau · Wissenschaftliches RAG D1. Öffentlicher Chat deaktiviert.",
    "Vista previa de Admin · RAG científico D1. Chat público no disponible.",
    "管理者プレビュー・科学RAG D1。公開チャットは利用できません。",
    "관리자 미리보기 · 과학 RAG D1. 공개 채팅은 비활성화 상태입니다.",
    "管理员预览 · 科学 RAG D1。公开聊天暂不可用。"
  ],
  "Suggested questions": [
    "Questions suggérées",
    "Vorgeschlagene Fragen",
    "Preguntas sugeridas",
    "質問の例",
    "추천 질문",
    "推荐问题"
  ],
  "Antenna services": [
    "Services d’antennes",
    "Antennendienstleistungen",
    "Servicios de antenas",
    "アンテナサービス",
    "안테나 서비스",
    "天线服务"
  ],
  "RF filters": [
    "Filtres RF",
    "HF-Filter",
    "Filtros RF",
    "RFフィルター",
    "RF 필터",
    "射频滤波器"
  ],
  "About Dr Bulja": [
    "À propos de Dr Bulja",
    "Über Dr. Bulja",
    "Acerca del Dr. Bulja",
    "Dr Buljaについて",
    "Dr Bulja 소개",
    "关于 Dr Bulja"
  ],
  "What antenna design services are available?": [
    "Quels services de conception d’antennes proposez-vous ?",
    "Welche Antennendesign-Leistungen gibt es?",
    "¿Qué servicios de diseño de antenas ofrecen?",
    "どのようなアンテナ設計サービスがありますか？",
    "어떤 안테나 설계 서비스를 제공하나요?",
    "有哪些天线设计服务？"
  ],
  "What RF filters are available?": [
    "Quels filtres RF sont disponibles ?",
    "Welche HF-Filter sind verfügbar?",
    "¿Qué filtros RF están disponibles?",
    "どのようなRFフィルターがありますか？",
    "어떤 RF 필터를 제공하나요?",
    "有哪些射频滤波器？"
  ],
  "Who is Dr. Senad Bulja?": [
    "Qui est le Dr Senad Bulja ?",
    "Wer ist Dr. Senad Bulja?",
    "¿Quién es el Dr. Senad Bulja?",
    "Senad Bulja博士とはどのような人物ですか？",
    "Senad Bulja 박사는 누구인가요?",
    "Senad Bulja 博士是谁？"
  ],
  "Verification is required before your first question.": [
    "Une vérification est requise avant votre première question.",
    "Vor der ersten Frage ist eine Verifizierung erforderlich.",
    "Es necesaria una verificación antes de la primera pregunta.",
    "最初の質問の前に本人確認が必要です。",
    "첫 질문 전에 인증이 필요합니다.",
    "首次提问前需要验证。"
  ],
  "Ask a question": [
    "Posez une question",
    "Frage stellen",
    "Haga una pregunta",
    "質問を入力",
    "질문 입력",
    "输入问题"
  ],
  "Ask a question...": [
    "Posez votre question…",
    "Stellen Sie Ihre Frage…",
    "Escriba su pregunta…",
    "ご質問を入力…",
    "질문 입력…",
    "输入您的问题…"
  ],
  "Chat is currently unavailable": [
    "Le chat est actuellement indisponible",
    "Chat ist derzeit nicht verfügbar",
    "El chat no está disponible",
    "チャットは現在利用できません",
    "채팅을 현재 사용할 수 없습니다",
    "聊天暂不可用"
  ],
  "Send message": [
    "Envoyer le message",
    "Nachricht senden",
    "Enviar mensaje",
    "メッセージを送信",
    "메시지 보내기",
    "发送消息"
  ],
  "Answers are based on available website sources.": [
    "Les réponses s’appuient sur les sources disponibles du site.",
    "Antworten basieren auf verfügbaren Website-Quellen.",
    "Las respuestas se basan en las fuentes disponibles del sitio.",
    "回答はサイトで確認できる資料に基づきます。",
    "답변은 웹사이트에서 확인 가능한 자료를 바탕으로 합니다.",
    "回答依据网站可查证的资料。"
  ],
  "Start a new conversation": [
    "Démarrer une nouvelle conversation",
    "Neues Gespräch beginnen",
    "Iniciar una nueva conversación",
    "新しい会話を始める",
    "새 대화 시작",
    "开始新对话"
  ],
  "New chat": [
    "Nouveau chat",
    "Neuer Chat",
    "Nuevo chat",
    "新しいチャット",
    "새 채팅",
    "新聊天"
  ],
  "Copy": [
    "Copier",
    "Kopieren",
    "Copiar",
    "コピー",
    "복사",
    "复制"
  ],
  "Copied": [
    "Copié",
    "Kopiert",
    "Copiado",
    "コピーしました",
    "복사됨",
    "已复制"
  ],
  "Copy failed": [
    "Échec de la copie",
    "Kopieren fehlgeschlagen",
    "Error al copiar",
    "コピーに失敗しました",
    "복사 실패",
    "复制失败"
  ],
  "Copy assistant response": [
    "Copier la réponse",
    "Antwort kopieren",
    "Copiar respuesta",
    "回答をコピー",
    "답변 복사",
    "复制回答"
  ],
  "Supporting sources": [
    "Sources consultées",
    "Belegquellen",
    "Fuentes de respaldo",
    "参照資料",
    "참고 자료",
    "参考来源"
  ],
  "Website source": [
    "Source du site",
    "Website-Quelle",
    "Fuente del sitio",
    "サイトの出典",
    "웹사이트 출처",
    "网站来源"
  ],
  "Finding relevant website sources…": [
    "Recherche de sources fiables sur le site…",
    "Relevante Website-Quellen werden gesucht…",
    "Buscando fuentes relevantes del sitio…",
    "サイト内の関連資料を検索しています…",
    "웹사이트의 관련 자료를 찾는 중…",
    "正在查找网站相关资料…"
  ],
  "Your Admin session has expired. Sign in again to continue Preview.": [
    "La session Admin a expiré. Reconnectez-vous.",
    "Admin-Sitzung abgelaufen. Bitte erneut anmelden.",
    "La sesión de Admin ha caducado. Inicie sesión de nuevo.",
    "管理者セッションが期限切れです。再ログインしてください。",
    "관리자 세션이 만료되었습니다. 다시 로그인하세요.",
    "管理员会话已过期，请重新登录。"
  ],
  "Your account does not have permission to use Admin Preview.": [
    "Votre compte n’a pas accès à l’aperçu Admin.",
    "Keine Berechtigung für die Admin-Vorschau.",
    "No tiene permiso para la vista previa Admin.",
    "管理者プレビューへの権限がありません。",
    "관리자 미리보기 권한이 없습니다.",
    "您无权使用管理员预览。"
  ],
  "Your verification session expired. Please retry your question.": [
    "La session de vérification a expiré. Réessayez.",
    "Verifizierung abgelaufen. Bitte erneut versuchen.",
    "La verificación ha caducado. Vuelva a intentar.",
    "認証の有効期限が切れました。再度お試しください。",
    "인증 시간이 만료되었습니다. 다시 시도하세요.",
    "验证会话已过期，请重试。"
  ],
  "Admin Preview message limit reached. Please try again later.": [
    "Limite des messages Admin atteinte. Réessayez plus tard.",
    "Admin-Nachrichtenlimit erreicht. Bitte später erneut versuchen.",
    "Se alcanzó el límite de mensajes de Admin. Inténtelo más tarde.",
    "管理者プレビューの上限に達しました。後で再試行してください。",
    "관리자 메시지 한도 초과. 나중에 다시 시도하세요.",
    "管理员预览消息次数已达上限，请稍后重试。"
  ],
  "The assistant is temporarily unavailable. Please try again later.": [
    "L’assistant est momentanément indisponible. Réessayez plus tard.",
    "Assistent vorübergehend nicht verfügbar. Bitte später erneut versuchen.",
    "El asistente no está disponible temporalmente. Inténtelo más tarde.",
    "アシスタントは一時的に利用できません。後でお試しください。",
    "도우미가 일시적으로 중단되었습니다. 나중에 다시 시도하세요.",
    "助手暂不可用，请稍后重试。"
  ],
  "Unable to answer. Please try again.": [
    "Impossible de répondre. Veuillez réessayer.",
    "Antwort nicht möglich. Bitte erneut versuchen.",
    "No se pudo responder. Vuelva a intentarlo.",
    "回答できませんでした。再度お試しください。",
    "답변할 수 없습니다. 다시 시도하세요.",
    "无法回答，请重试。"
  ],
  "This request took too long. Please retry.": [
    "Le délai de réponse est dépassé. Réessayez.",
    "Zeitüberschreitung. Bitte erneut versuchen.",
    "La solicitud tardó demasiado. Vuelva a intentarlo.",
    "処理がタイムアウトしました。再度お試しください。",
    "요청 시간이 초과되었습니다. 다시 시도하세요.",
    "请求超时，请重试。"
  ],
  "Unable to connect. Please try again.": [
    "Connexion impossible. Veuillez réessayer.",
    "Verbindung fehlgeschlagen. Bitte erneut versuchen.",
    "No se pudo conectar. Vuelva a intentarlo.",
    "接続できません。再度お試しください。",
    "연결할 수 없습니다. 다시 시도하세요.",
    "无法连接，请重试。"
  ],
  "Ask D1 in Admin Preview...": [
    "Interroger D1 dans l’aperçu Admin…",
    "D1 in Admin-Vorschau fragen…",
    "Preguntar a D1 en vista previa Admin…",
    "管理者プレビューでD1に質問…",
    "관리자 미리보기에서 D1에 질문…",
    "在管理员预览中向 D1 提问…"
  ],
  "Admin diagnostic trace": [
    "Diagnostic Admin",
    "Admin-Diagnose",
    "Diagnóstico Admin",
    "管理者診断情報",
    "관리자 진단 기록",
    "管理员诊断信息"
  ],
  "Chat verification is not configured. Please contact the website administrator.": [
    "Vérification indisponible. Contactez l’administrateur du site.",
    "Chat-Verifizierung nicht konfiguriert. Bitte Administrator kontaktieren.",
    "La verificación no está configurada. Contacte al administrador.",
    "チャット認証が設定されていません。サイト管理者にご連絡ください。",
    "채팅 인증이 구성되지 않았습니다. 관리자에게 문의하세요.",
    "聊天验证尚未配置，请联系管理员。"
  ],
  "Verification failed. Please try again.": [
    "Échec de la vérification. Veuillez réessayer.",
    "Verifizierung fehlgeschlagen. Bitte erneut versuchen.",
    "Verificación fallida. Vuelva a intentarlo.",
    "認証に失敗しました。再度お試しください。",
    "인증에 실패했습니다. 다시 시도하세요.",
    "验证失败，请重试。"
  ],
  "Verification expired. Please retry.": [
    "Vérification expirée. Veuillez réessayer.",
    "Verifizierung abgelaufen. Bitte erneut versuchen.",
    "La verificación ha caducado. Vuelva a intentarlo.",
    "認証期限が切れました。再度お試しください。",
    "인증이 만료되었습니다. 다시 시도하세요.",
    "验证已过期，请重试。"
  ],
  "Verification cannot be displayed": [
    "La vérification ne peut pas être affichée",
    "Verifizierung kann nicht angezeigt werden",
    "No se puede mostrar la verificación",
    "認証画面を表示できません",
    "인증 화면을 표시할 수 없습니다",
    "无法显示验证界面"
  ],
  "Verification was not accepted. Please retry.": [
    "La vérification a échoué. Réessayez.",
    "Verifizierung nicht akzeptiert. Bitte erneut versuchen.",
    "La verificación no fue aceptada. Vuelva a intentarlo.",
    "認証が受け付けられませんでした。再度お試しください。",
    "인증이 승인되지 않았습니다. 다시 시도하세요.",
    "验证未通过，请重试。"
  ],
  "Turnstile unavailable": [
    "Turnstile indisponible",
    "Turnstile nicht verfügbar",
    "Turnstile no disponible",
    "Turnstileを利用できません",
    "Turnstile을 사용할 수 없습니다",
    "Turnstile 不可用"
  ],
  "Could not load verification": [
    "Impossible de charger la vérification",
    "Verifizierung konnte nicht geladen werden",
    "No se pudo cargar la verificación",
    "認証を読み込めません",
    "인증을 불러올 수 없습니다",
    "无法加载验证"
  ],
  "Too many requests": ["Trop de requêtes. Réessayez plus tard.", "Zu viele Anfragen. Bitte später erneut versuchen.", "Demasiadas solicitudes. Inténtelo más tarde.", "リクエストが多すぎます。しばらくしてから再試行してください。", "요청이 너무 많습니다. 나중에 다시 시도하세요.", "请求过多，请稍后重试。"],
  "An AI request is already processing. Retry shortly.": ["Une requête IA est déjà en cours. Réessayez dans un instant.", "Eine KI-Anfrage wird bereits verarbeitet. Bitte versuchen Sie es in Kürze erneut.", "Ya se está procesando una solicitud de IA. Inténtelo en breve.", "AIへのリクエストを処理中です。少し待って再試行してください。", "AI 요청을 처리 중입니다. 잠시 후 다시 시도하세요.", "已有 AI 请求正在处理，请稍后重试。"],
  "Daily or short-term chat limit reached. Please try later.": ["Limite de conversation atteinte. Réessayez plus tard.", "Chat-Limit erreicht. Bitte später erneut versuchen.", "Se ha alcanzado el límite de chat. Inténtelo más tarde.", "チャットの利用上限に達しました。後ほど再試行してください。", "채팅 이용 한도에 도달했습니다. 나중에 다시 시도하세요.", "已达到聊天使用上限，请稍后重试。"],
  "Daily AI budget reached": ["Budget IA quotidien atteint.", "Tägliches KI-Budget erreicht.", "Se ha alcanzado el presupuesto diario de IA.", "AIの日次利用予算に達しました。", "일일 AI 사용 예산에 도달했습니다.", "已达到每日 AI 使用预算。"],
  "Question length must be 1–500 characters": ["La question doit contenir entre 1 et 500 caractères.", "Die Frage muss 1–500 Zeichen lang sein.", "La pregunta debe tener entre 1 y 500 caracteres.", "質問は1〜500文字で入力してください。", "질문은 1~500자로 입력하세요.", "问题长度须为 1–500 个字符。"],
  "Payload too large": ["Message trop volumineux.", "Nachricht zu groß.", "Mensaje demasiado grande.", "メッセージが長すぎます。", "메시지가 너무 깁니다.", "消息过大。"],
  "Human verification required": ["Vérification humaine requise.", "Menschliche Verifizierung erforderlich.", "Se requiere verificación humana.", "本人確認が必要です。", "사용자 인증이 필요합니다.", "需要人机验证。"],
} as const;
const index: Record<Exclude<SiteLocale,"en">,number>={fr:0,de:1,es:2,ja:3,ko:4,"zh-CN":5};
export function chatCopy(locale:SiteLocale,key:string):string {
 if(locale==="en")return key;
 const variants=translations[key];
 if(!variants)throw new Error(`Missing chatbot translation ${locale}/${key}`);
 return variants[index[locale]];
}
export function chatWidgetDictionary(locale:SiteLocale):Record<string,string> {
 return Object.fromEntries(Object.keys(translations).map(k=>[k,chatCopy(locale,k)]));
}
