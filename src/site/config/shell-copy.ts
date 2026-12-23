import type { SiteLocale } from "./locale";

/** Interface and form labels only. Editorial/scientific content stays in EmDash. */
interface ShellCopy {
  search: string; contact: string; openMenu: string; language: string;
  contactHeading: string; contactIntro: string;
  name: string; phone: string; email: string; message: string;
  consent: string; submit: string; sending: string; sendingNote: string;
  success: string; failure: string; newsletter: string; signUp: string;
  newsletterNote: string; social: string; missingTranslation: string;
}
export const SHELL_COPY: Record<SiteLocale, ShellCopy> = {
  en: {
    search: "Search website", contact: "Contact", openMenu: "Open navigation", language: "Language",
    contactHeading: "Contact Us", contactIntro: "Interested in our products, services, or potential collaborations? Leave your contact details and a message, and Dr Bulja will get back to you.",
    name: "Name", phone: "Phone", email: "Email", message: "Message", consent: "I agree to receive email notifications",
    submit: "Submit", sending: "Sending…", sendingNote: "Sending your enquiry…", success: "Thank you. Your enquiry has been sent successfully.", failure: "Unable to send message. Please try again.",
    newsletter: "Your email address", signUp: "Sign up", newsletterNote: "For newsletter subscriptions, please contact Dr Bulja directly.", social: "Dr Bulja social networks", missingTranslation: "Translation awaiting review",
  },
  fr: {
    search: "Rechercher sur le site", contact: "Contact", openMenu: "Ouvrir le menu", language: "Langue",
    contactHeading: "Contactez-nous", contactIntro: "Vous souhaitez en savoir plus sur nos produits, nos services ou une collaboration ? Laissez vos coordonnées et un message afin que Dr Bulja puisse vous répondre.",
    name: "Nom", phone: "Téléphone", email: "E-mail", message: "Message", consent: "J’accepte de recevoir des notifications par e-mail",
    submit: "Envoyer", sending: "Envoi…", sendingNote: "Envoi de votre demande…", success: "Merci. Votre message a bien été envoyé.", failure: "Impossible d’envoyer le message. Veuillez réessayer.",
    newsletter: "Votre adresse e-mail", signUp: "S’inscrire", newsletterNote: "Pour vous abonner, contactez directement Dr Bulja.", social: "Réseaux sociaux de Dr Bulja", missingTranslation: "Traduction en attente de validation",
  },
  de: {
    search: "Website durchsuchen", contact: "Kontakt", openMenu: "Navigation öffnen", language: "Sprache",
    contactHeading: "Kontaktieren Sie uns", contactIntro: "Interessieren Sie sich für unsere Produkte, Dienstleistungen oder eine Zusammenarbeit? Hinterlassen Sie Ihre Kontaktdaten und eine Nachricht, damit Dr Bulja Ihnen antworten kann.",
    name: "Name", phone: "Telefon", email: "E-Mail", message: "Nachricht", consent: "Ich stimme E-Mail-Benachrichtigungen zu",
    submit: "Absenden", sending: "Wird gesendet…", sendingNote: "Ihre Anfrage wird gesendet…", success: "Vielen Dank. Ihre Anfrage wurde erfolgreich gesendet.", failure: "Nachricht konnte nicht gesendet werden. Bitte versuchen Sie es erneut.",
    newsletter: "Ihre E-Mail-Adresse", signUp: "Anmelden", newsletterNote: "Für das Newsletter-Abonnement kontaktieren Sie Dr Bulja bitte direkt.", social: "Social-Media-Profile von Dr Bulja", missingTranslation: "Übersetzung wartet auf Freigabe",
  },
  es: {
    search: "Buscar en el sitio", contact: "Contacto", openMenu: "Abrir navegación", language: "Idioma",
    contactHeading: "Contáctenos", contactIntro: "¿Le interesan nuestros productos, servicios o posibles colaboraciones? Déjenos sus datos de contacto y un mensaje para que Dr Bulja pueda responderle.",
    name: "Nombre", phone: "Teléfono", email: "Correo electrónico", message: "Mensaje", consent: "Acepto recibir notificaciones por correo electrónico",
    submit: "Enviar", sending: "Enviando…", sendingNote: "Enviando su consulta…", success: "Gracias. Su consulta se ha enviado correctamente.", failure: "No se pudo enviar el mensaje. Inténtelo de nuevo.",
    newsletter: "Su correo electrónico", signUp: "Suscribirse", newsletterNote: "Para suscribirse al boletín, contacte directamente con Dr Bulja.", social: "Redes sociales de Dr Bulja", missingTranslation: "Traducción pendiente de revisión",
  },
  ja: {
    search: "サイト内検索", contact: "お問い合わせ", openMenu: "メニューを開く", language: "言語",
    contactHeading: "お問い合わせ", contactIntro: "製品、サービス、共同研究・協業についてのご相談は、連絡先とメッセージをお送りください。Dr Bulja が返信いたします。",
    name: "お名前", phone: "電話番号", email: "メールアドレス", message: "メッセージ", consent: "メール通知の受信に同意します",
    submit: "送信", sending: "送信中…", sendingNote: "お問い合わせを送信しています…", success: "ありがとうございます。お問い合わせを送信しました。", failure: "送信できませんでした。もう一度お試しください。",
    newsletter: "メールアドレス", signUp: "登録", newsletterNote: "ニュースレターの購読については、Dr Bulja に直接お問い合わせください。", social: "Dr Bulja のソーシャルメディア", missingTranslation: "翻訳は確認待ちです",
  },
  ko: {
    search: "사이트 검색", contact: "문의", openMenu: "메뉴 열기", language: "언어",
    contactHeading: "문의하기", contactIntro: "제품, 서비스 또는 협업에 관심이 있으신가요? 연락처와 메시지를 남겨 주시면 Dr Bulja가 답변해 드립니다.",
    name: "이름", phone: "전화번호", email: "이메일", message: "메시지", consent: "이메일 알림 수신에 동의합니다",
    submit: "보내기", sending: "전송 중…", sendingNote: "문의 내용을 보내고 있습니다…", success: "감사합니다. 문의가 성공적으로 전송되었습니다.", failure: "메시지를 보낼 수 없습니다. 다시 시도해 주세요.",
    newsletter: "이메일 주소", signUp: "가입", newsletterNote: "뉴스레터 구독은 Dr Bulja에게 직접 문의해 주세요.", social: "Dr Bulja 소셜 미디어", missingTranslation: "번역 검토 대기 중",
  },
  "zh-CN": {
    search: "站内搜索", contact: "联系", openMenu: "打开导航", language: "语言",
    contactHeading: "联系我们", contactIntro: "如果您对我们的产品、服务或潜在合作感兴趣，请留下联系方式和留言，Dr Bulja 将与您联系。",
    name: "姓名", phone: "电话", email: "电子邮箱", message: "留言", consent: "我同意接收电子邮件通知",
    submit: "提交", sending: "正在发送…", sendingNote: "正在发送您的咨询…", success: "谢谢！您的咨询已成功发送。", failure: "发送失败，请重试。",
    newsletter: "您的电子邮箱", signUp: "订阅", newsletterNote: "如需订阅简报，请直接联系 Dr Bulja。", social: "Dr Bulja 社交媒体", missingTranslation: "译文待审核",
  },
};
