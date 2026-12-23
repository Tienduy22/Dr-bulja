/** Curated locale translations for the six Services overview paragraphs.
 * Source facts (20 years, publication/patent counts, 2020 recognition) are
 * preserved; editorial review is still required before treating them as CMS translations.
 */
import type { SiteLocale } from "./locale";
const paragraphs: Record<Exclude<SiteLocale,"en">, readonly string[]> = {
  "fr": [
    "Notre mission est de transformer rapidement le marché grâce à des conceptions RF et à ondes millimétriques de pointe. Par l’innovation continue et l’élargissement de notre portefeuille de propriété intellectuelle, nous proposons à chaque client des solutions personnalisées. Nous construisons des partenariats solides tout au long du développement du produit, de la conception initiale et du prototypage jusqu’à la fabrication à grande échelle.",
    "Forts d’un vaste portefeuille de brevets, nous cherchons à repousser les limites des circuits RF et à ondes millimétriques et à démontrer toutes les possibilités de la conception RF.",
    "Avec plus de 20 ans d’expérience dans la conception de circuits RF et à ondes millimétriques, nous développons des solutions sur mesure selon les besoins de nos clients. Nos normes de conception rigoureuses reposent sur l’évaluation de paramètres essentiels : dimensions, pertes, réponses parasites, tenue en puissance et stabilité thermique.",
    "Notre expertise va au-delà de la conception : nous adaptons chaque circuit aux contraintes de fabrication et tirons parti des ressources de nos partenaires industriels internationaux. Donnons ensemble vie à votre projet RF.",
    "Notre expertise couvre les RF, la compatibilité électromagnétique (CEM) et les télécommunications. Les contributions du Dr Bulja comprennent quatre publications dans des revues Nature et plus de 70 articles évalués par des pairs. Inventeur créatif reconnu à l’international, il a déposé plus de 70 brevets concernant les RF, les réseaux de capteurs sans fil (WSN), l’Internet des objets (IoT) et les systèmes sans fil.",
    "Au-delà de ses travaux scientifiques, le Dr Bulja a eu un impact commercial stratégique en intégrant sa propre technologie à la feuille de route future de Nokia et en contribuant au transfert de la technologie des surfaces intelligentes. En 2020, Nokia l’a distingué comme « Top Inventor in Implementation Patent First Filings »."
  ],
  "de": [
    "Unsere Mission ist es, den Markt durch die schnelle Entwicklung modernster HF- und Millimeterwellentechnik voranzubringen. Durch kontinuierliche Innovation und den Ausbau unseres geistigen Eigentums bieten wir jedem Kunden maßgeschneiderte Lösungen. Wir begleiten unsere Partner über den gesamten Produktlebenszyklus hinweg – vom ersten Konzept und Prototyp bis zur Serienfertigung.",
    "Mit unserem umfangreichen Patentportfolio möchten wir die Grenzen von HF- und Millimeterwellenschaltungen neu definieren und die vielfältigen Möglichkeiten des HF-Designs aufzeigen.",
    "Auf mehr als 20 Jahre Erfahrung im Entwurf von HF- und Millimeterwellenschaltungen gestützt, entwickeln wir individuelle Lösungen für die Anforderungen unserer Kunden. Unsere hohen Designstandards berücksichtigen sorgfältig wichtige Eingangsparameter wie Baugröße, Verluste, unerwünschte Frequenzanteile, Belastbarkeit und Temperaturstabilität.",
    "Unser Know-how geht über den Entwurf hinaus: Wir passen jede Schaltung an konkrete Fertigungsbedingungen an und nutzen die Möglichkeiten unserer weltweiten Produktionspartner. Lassen Sie uns Ihre HF-Idee gemeinsam verwirklichen.",
    "Unsere Fachkenntnisse umfassen HF-Technik, elektromagnetische Verträglichkeit (EMV) und Telekommunikation. Zu Dr. Buljas wissenschaftlichen Beiträgen zählen vier Veröffentlichungen in Nature-Fachzeitschriften und mehr als 70 begutachtete Artikel. Als international anerkannter Erfinder hat er mehr als 70 Patente im Bereich HF, drahtlose Sensornetze (WSN), Internet der Dinge (IoT) und Funksysteme angemeldet.",
    "Über seine wissenschaftlichen Leistungen hinaus hat Dr. Bulja strategische Geschäftserfolge erzielt: Er brachte eigene Technologie in die künftige Technologie-Roadmap von Nokia ein und unterstützte den Transfer von Smart-Surface-Technologie. 2020 zeichnete Nokia ihn als „Top Inventor in Implementation Patent First Filings“ aus."
  ],
  "es": [
    "Nuestra misión es transformar el mercado con diseños avanzados de RF y ondas milimétricas desarrollados con rapidez. Gracias a la innovación continua y a la ampliación de nuestra propiedad intelectual, ofrecemos soluciones personalizadas a cada cliente. Construimos alianzas sólidas durante todo el recorrido del producto, desde el concepto inicial y los prototipos hasta la fabricación a gran escala.",
    "Con una amplia cartera de patentes, aspiramos a redefinir los límites de los circuitos de RF y ondas milimétricas y mostrar todas las posibilidades del diseño de RF.",
    "Con más de 20 años de experiencia en el diseño de circuitos de RF y ondas milimétricas, desarrollamos soluciones a medida de las necesidades de nuestros clientes. Aplicamos estándares de diseño rigurosos al evaluar parámetros fundamentales: tamaño, pérdidas, respuestas espurias, capacidad de manejo de potencia y estabilidad térmica.",
    "Nuestra experiencia va más allá del diseño: ajustamos cada circuito a sus condiciones de fabricación y aprovechamos los recursos de nuestros socios industriales internacionales. Convirtamos su visión de RF en realidad.",
    "Nuestra experiencia abarca RF, compatibilidad electromagnética (CEM) y telecomunicaciones. Entre las contribuciones del Dr. Bulja figuran cuatro publicaciones en revistas Nature y más de 70 artículos revisados por pares. Como inventor creativo reconocido internacionalmente, ha presentado más de 70 patentes en RF, redes de sensores inalámbricos (WSN), Internet de las cosas (IoT) y sistemas inalámbricos.",
    "Además de su excelencia científica, el Dr. Bulja ha logrado un impacto empresarial estratégico al integrar tecnología propia en la hoja de ruta futura de Nokia y facilitar la transferencia de tecnología de superficies inteligentes. En 2020, Nokia lo reconoció como «Top Inventor in Implementation Patent First Filings»."
  ],
  "ja": [
    "私たちは最先端のRF・ミリ波設計を迅速に提供し、市場に変革をもたらすことを使命としています。継続的な技術革新と知的財産の拡充を通じて、お客様一人ひとりに合わせたソリューションを提供します。初期構想や試作から量産まで、製品開発の全工程で強固なパートナーシップを築きます。",
    "幅広い特許ポートフォリオを基盤として、RF・ミリ波回路の限界に挑み、RF設計のさまざまな可能性を追求しています。",
    "RF・ミリ波回路設計で20年以上にわたり培った経験を生かし、お客様の要件に応じたカスタムソリューションを開発します。寸法、損失、スプリアス応答、電力耐性、温度安定性といった重要な設計パラメータを慎重に評価・反映し、厳格な設計基準を維持しています。",
    "私たちの専門性は設計だけにとどまりません。個々の回路を製造上の制約に合わせて最適化し、世界各地の製造パートナーのリソースを活用します。RF技術の構想を具体的な製品へとつなげます。",
    "私たちの専門領域はRF、電磁両立性（EMC）、通信技術に及びます。Bulja博士の主な研究実績には、Nature系列誌に掲載された4件の論文と、査読付き論文70件以上があります。国際的に認められた発明家として、RF、無線センサーネットワーク（WSN）、IoT、無線システムの分野で70件以上の特許を出願しています。",
    "Bulja博士は科学研究に加え、自らの技術をNokiaの将来技術ロードマップに組み込み、スマートサーフェス技術の移転を進めるなど、事業面でも戦略的成果を上げました。2020年にはNokiaから「Top Inventor in Implementation Patent First Filings」として表彰されました。"
  ],
  "ko": [
    "우리는 최첨단 RF·밀리미터파 설계를 신속하게 제공하여 시장을 혁신하는 것을 사명으로 삼고 있습니다. 지속적인 혁신과 지식재산 포트폴리오 확대를 통해 고객별 맞춤 솔루션을 제공합니다. 초기 개념 설계와 시제품 개발부터 대량 생산까지 제품 개발 전 과정에서 긴밀한 협력 관계를 구축합니다.",
    "광범위한 특허 포트폴리오를 바탕으로 RF·밀리미터파 회로의 기술적 한계를 넓히고 RF 설계의 다양한 가능성을 보여 주고자 합니다.",
    "RF·밀리미터파 회로 설계 분야에서 20년 이상 쌓은 경험으로 고객의 요구에 맞는 솔루션을 개발합니다. 크기, 손실, 스퓨리어스 응답, 전력 처리 능력, 온도 안정성 등 중요한 설계 변수를 면밀히 평가하고 반영하여 엄격한 설계 기준을 지킵니다.",
    "우리의 전문성은 설계에 그치지 않습니다. 각 회로를 실제 제조 조건에 맞게 조정하고 전 세계 제조 파트너의 자원을 활용합니다. 고객의 RF 기술 구상을 현실로 구현합니다.",
    "전문 분야는 RF, 전자기 적합성(EMC), 통신 기술을 아우릅니다. Bulja 박사는 Nature 계열 학술지에 4편, 동료 심사를 거친 논문을 70편 이상 발표했습니다. 국제적으로 인정받는 발명가로서 RF, 무선 센서 네트워크(WSN), 사물인터넷(IoT), 무선 시스템 분야에서 70건 이상의 특허를 출원했습니다.",
    "Bulja 박사는 과학적 성과뿐 아니라 자체 기술을 Nokia의 미래 기술 로드맵에 반영하고 스마트 표면 기술 이전을 추진하며 전략적인 사업 성과를 달성했습니다. 2020년에는 Nokia에서 ‘Top Inventor in Implementation Patent First Filings’로 선정되었습니다."
  ],
  "zh-CN": [
    "我们的使命是快速提供先进的射频和毫米波设计，推动市场创新。通过持续研发和扩大知识产权布局，我们为每位客户提供定制化解决方案。我们与合作伙伴建立长期关系，覆盖从初始概念设计、原型开发到规模化生产的完整产品过程。",
    "凭借丰富的专利组合，我们致力于突破射频和毫米波电路的传统界限，展现射频设计的广阔可能性。",
    "我们拥有超过20年的射频与毫米波电路设计经验，可根据客户需求开发定制方案。我们严格评估并纳入尺寸、损耗、杂散响应、功率承载能力及温度稳定性等关键设计参数，确保高标准的设计质量。",
    "我们的专业能力不仅限于设计：还会针对具体制造条件优化每个电路，并利用全球制造合作伙伴的资源。我们帮助您将射频技术构想转化为现实。",
    "我们的专业领域覆盖射频、电磁兼容（EMC）和电信技术。Bulja 博士的科研成果包括在 Nature 系列期刊发表的4篇论文，以及70余篇同行评审论文。作为享有国际声誉的发明家，他已在射频、无线传感器网络（WSN）、物联网（IoT）及无线系统等领域提交了70多项专利申请。",
    "除了科研成就，Bulja 博士还取得了重要的战略商业成果：将其自主技术纳入 Nokia 的未来技术路线图，并推动智能表面技术转移。2020年，他获得 Nokia 的“Top Inventor in Implementation Patent First Filings”荣誉。"
  ]
};
const en: readonly string[] = [
  "At our core, we are driven by a mission to revolutionize the market with cutting-edge RF/mm-wave designs in a rapid fashion. Through relentless innovation and continuous expansion of our intellectual property footprint, we deliver unparalleled, customized solutions to each of our valued customers. We establish strong partnerships throughout the entire product journey, from initial concept design and prototyping to large-scale manufacturing.",
  "With an extensive patent portfolio, we firmly believe in redefining the boundaries of RF/mm-wave circuits, showcasing the limitless possibilities in RF design.",
  "With a legacy of over 20 years in RF/mm-wave circuit design, we excel at crafting custom solutions tailored to our clients’ needs. We uphold uncompromising design standards through diligently evaluating and incorporating specifications of key input parameters such as size, losses, spurious response, power handling capability, and temperature stability.",
  "Our expertise extends beyond design; we fine-tune each circuit to accommodate specific manufacturing constraints and leverage resources from our global manufacturing partners. Experience transforming your RF vision into a reality with us today!",
  "Our expertise spans RF, EMC, and telecommunications, as evidenced by Dr Bulja’s noteworthy contributions: four publications in prestigious Nature Journals and over 70 peer-reviewed articles. As a creative and internationally recognized inventor, Dr Bulja has amassed an impressive portfolio of over 70 filed patents in the fields of RF, WSN, IoT, and wireless systems.",
  "Beyond scientific excellence, Dr Bulja has demonstrated a strategic business impact by successfully integrating his own technology into Nokia’s future roadmap and facilitating the transfer of smart surface technology. In 2020, Dr Bulja was honored as a “Top Inventor in Implementation Patent First Filings” with Nokia."
];
export function servicesParagraph(locale: SiteLocale, index: number): string {
 const values=locale==="en"?en:paragraphs[locale];
 if(index<0 || index>=values.length) throw new Error(`Missing Services paragraph ${index} for ${locale}`);
 return values[index];
}
