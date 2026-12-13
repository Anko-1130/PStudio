export const PRICING_CURRENCIES = Object.freeze({
  ja: Object.freeze({ currency: "JPY", locale: "ja-JP", formatLocale: "en-US" }),
  en: Object.freeze({ currency: "USD", locale: "en-US" }),
  zh: Object.freeze({ currency: "CNY", locale: "zh-CN" }),
  es: Object.freeze({ currency: "EUR", locale: "es-ES" }),
  fr: Object.freeze({ currency: "EUR", locale: "fr-FR" }),
  ko: Object.freeze({ currency: "KRW", locale: "ko-KR" })
});

export const PRICING_COPY = Object.freeze({
  ja: {
    pageTitle: "料金プラン",
    pageDescription: "ログインなしでも基本的なゲーム開発と端末内保存が利用できます。ゲストデータは端末間で同期されません。Cloud同期・復元と有料プランの購入・契約管理には、事前ログインが必要です。",
    pageStatus: "プラン内容決定済み · オンライン購入は準備中",
    billingLabel: "料金表示期間", monthlyButton: "月払い", annualButton: "年払い",
    monthlyDescription: "月払いの料金を表示中", annualDescription: "年払いの料金を表示中（12か月分一括）",
    freeDescription: "PS言語を中心に、PStudioの基本的なゲーム開発機能を利用できます。",
    freeFeatures: ["基本的な2D・3D制作機能", "PS（.ps）開発環境", "ローカルプロジェクト・アセット管理", "Web向けビルド・基本デバッグ"],
    freePlanNote: "年払いなし", comingSoon: "提供予定・現在は利用できません",
    proFeatureHeading: "Proで追加される機能",
    proFeatures: ["クラウドプロジェクト・アセット保存容量 5GB", "複数端末間のプロジェクト同期", "クラウドバックアップとプロジェクトの復元", "実行ジョブの優先キューと拡張実行枠", "対象となるWeb書き出しでPStudioロゴを非表示"],
    proPlanNote: "年払い割引なし。機能と上限は提供開始前に確定して公開します。",
    annualBadge: "年払い 20% OFF", ultraFeatureHeading: "Ultraで追加・拡張される機能",
    ultraFeatures: ["クラウドプロジェクト・アセット保存容量 30GB", "Proより長いバックアップ保持期間と復元履歴", "実行ジョブの最上位優先キューと拡張実行枠", "高度な制作向けシェーダーパック", "RPG・システム・UI・イベント用テンプレート", "新機能の先行ベータアクセス", "ロードマップへの投票", "希望者向けサポータークレジット掲載"],
    creatorDescription: "PStudioの継続的な開発を支援する月額制のプランです。",
    creatorPlanNote: "継続支援プラン。年払い割引はありません。",
    donationTitle: "単発支援",
    donationDescription: "1回限りの任意支援です。下の一覧から金額を選択できます。",
    donationAmountLabel: "支援金額", donationPaymentState: "1回限り · 決済機能は準備中",
    donationCurrencyNote: "日本円（JPY）を基準にした参考換算額です。実際の請求通貨と金額は購入機能の提供時に明示します。",
    donationSeparationNote: "Creator Supportとは別の単発支援です。継続課金は発生せず、機能・特典・サブスクリプションは付与されません。",
    footerNote: "表示額は為替レートに基づく参考値です。購入機能、決済事業者、返金・解約条件および法定表示の確認が完了するまでは購入できません。年払いは12か月分の一括払いを想定しています。",
    fxReady: "JPYを基準にした参考換算です（レート日: {date}）。実際の請求額は購入時に確認できます。",
    fxPending: "為替レートを取得しています。取得中は日本円で表示します。",
    fxUnavailable: "為替レートを取得できませんでした。金額は日本円（JPY）で表示しています。",
    fxJpy: "表示通貨は日本円（JPY）です。",
    annualSummary: "年払い {price} / 年",
    annualDiscount: "年払い 20% OFF · 年間 {savings} お得",
    ultraPlanNote: "月払い合計 {monthly} / 年。年払い {annual}（20% OFF、{savings} お得）。機能・保持期間・実行上限は提供開始前に確定します。",
    freeSuffix: "無料", monthlySuffix: "/月", annualSuffix: "/年"
  },
  en: {
    pageTitle: "PStudio Pricing",
    pageDescription: "You can use core game-development features and save locally without signing in. Guest data stays on that device and does not sync across devices. Sign in before Cloud sync, restore, or paid-plan purchases and account management.",
    pageStatus: "Plans defined · Online purchases are not available yet",
    billingLabel: "Billing period", monthlyButton: "Monthly", annualButton: "Annual",
    monthlyDescription: "Showing monthly prices", annualDescription: "Showing annual prices (12 months billed together)",
    freeDescription: "Build games with the core PStudio features, centered on the PS programming language.",
    freeFeatures: ["Core 2D and 3D creation tools", "PS (.ps) development environment", "Local project and asset management", "Web builds and basic debugging"],
    freePlanNote: "No annual plan", comingSoon: "Planned · Not available yet",
    proFeatureHeading: "What Pro adds",
    proFeatures: ["5 GB of cloud project and asset storage", "Project sync across multiple devices", "Cloud backups and project restoration", "Priority execution queue and expanded job capacity", "Hide the PStudio logo in eligible Web exports"],
    proPlanNote: "No annual discount. Features and limits will be finalized before launch.",
    annualBadge: "20% OFF annually", ultraFeatureHeading: "What Ultra adds and expands",
    ultraFeatures: ["30 GB of cloud project and asset storage", "Longer backup retention and restore history than Pro", "Top-priority execution queue and expanded job capacity", "Advanced shader packs for creators", "RPG, system, UI, and event templates", "Early beta access to new features", "Roadmap voting", "Optional listing in supporter credits"],
    creatorDescription: "A recurring plan to support the continued development of PStudio.",
    creatorPlanNote: "Recurring support plan. No annual discount.",
    donationTitle: "One-Time Support",
    donationDescription: "Make a voluntary contribution once. Choose an amount from the list below.",
    donationAmountLabel: "Contribution amount", donationPaymentState: "One-time · Payments are coming soon",
    donationCurrencyNote: "Displayed as an estimate converted from JPY. The actual billing currency and amount will be shown when payments launch.",
    donationSeparationNote: "This is separate from Creator Support, which is a recurring plan. A one-time contribution does not start a subscription or unlock features or benefits.",
    footerNote: "Displayed local-currency amounts are estimates based on reference exchange rates. Purchases are unavailable until payment processing, refund and cancellation terms, and required legal disclosures are finalized. Annual billing represents 12 months paid together.",
    fxReady: "Estimated conversion from JPY using reference rates dated {date}. The final charge will be confirmed at checkout.",
    fxPending: "Loading exchange rates. Prices remain in JPY until rates are available.",
    fxUnavailable: "Exchange rates could not be loaded. Amounts are shown in JPY.",
    fxJpy: "Prices are shown in Japanese yen (JPY).",
    annualSummary: "Annual billing: {price} / year",
    annualDiscount: "20% off annually · Save {savings} per year",
    ultraPlanNote: "Monthly billing totals {monthly} per year. Annual billing is {annual} (20% off; save {savings}). Feature availability, retention, and execution limits will be confirmed before launch.",
    freeSuffix: "Free", monthlySuffix: "/month", annualSuffix: "/year"
  },
  zh: {
    pageTitle: "PStudio 价格方案",
    pageDescription: "无需登录即可使用核心游戏开发功能并在本机保存。访客数据不会在设备之间同步。使用云同步、恢复以及购买或管理付费方案前，需要先登录。",
    pageStatus: "方案已确定 · 在线购买尚未开放",
    billingLabel: "计费周期", monthlyButton: "按月", annualButton: "按年",
    monthlyDescription: "当前显示月付价格", annualDescription: "当前显示年付价格（一次支付12个月）",
    freeDescription: "以 PS 编程语言为核心，使用 PStudio 的基础游戏开发功能。",
    freeFeatures: ["基础 2D 与 3D 制作功能", "PS（.ps）开发环境", "本地项目与资源管理", "Web 构建与基础调试"],
    freePlanNote: "无年付方案", comingSoon: "计划提供 · 目前尚不可用",
    proFeatureHeading: "Pro 新增功能",
    proFeatures: ["5GB 云端项目与资源存储空间", "多设备项目同步", "云端备份与项目恢复", "优先执行队列与扩展任务容量", "在符合条件的 Web 导出中隐藏 PStudio 标志"],
    proPlanNote: "年付无折扣。功能与限制将在正式开放前确定并公布。",
    annualBadge: "年付优惠 20%", ultraFeatureHeading: "Ultra 新增与扩展功能",
    ultraFeatures: ["30GB 云端项目与资源存储空间", "比 Pro 更长的备份保留时间与恢复记录", "最高优先级执行队列与扩展任务容量", "面向高级创作的着色器包", "RPG、系统、UI 与活动模板", "新功能抢先测试资格", "路线图投票", "可选择展示在支持者名单中"],
    creatorDescription: "通过周期性方案支持 PStudio 的持续开发。",
    creatorPlanNote: "周期性支持方案，年付无折扣。",
    donationTitle: "单次支持",
    donationDescription: "一次性的自愿支持，可从下方列表中选择金额。",
    donationAmountLabel: "支持金额", donationPaymentState: "仅一次 · 支付功能准备中",
    donationCurrencyNote: "金额以日元（JPY）为基准进行参考换算。正式付款时将明确显示实际结算币种与金额。",
    donationSeparationNote: "本项目与 Creator Support 的周期性方案相互独立。单次支持不会产生续费，也不会解锁功能、权益或订阅。",
    footerNote: "本地货币金额为参考汇率换算值。支付处理、退款与取消条款及法定信息确认完成前，暂不开放购买。年付表示一次支付12个月费用。",
    fxReady: "基于 JPY 的参考汇率换算（汇率日期：{date}）。最终扣款金额将在结算时确认。",
    fxPending: "正在获取汇率。汇率可用前暂以日元显示。",
    fxUnavailable: "无法获取汇率，目前以日元（JPY）显示金额。",
    fxJpy: "当前显示货币为日元（JPY）。",
    annualSummary: "年付 {price} / 年",
    annualDiscount: "年付优惠 20% · 每年节省 {savings}",
    ultraPlanNote: "按月支付全年合计 {monthly}；按年支付 {annual}（优惠 20%，节省 {savings}）。功能、保留期限与执行限制将在开放前确定。",
    freeSuffix: "免费", monthlySuffix: "/月", annualSuffix: "/年"
  },
  es: {
    pageTitle: "Precios de PStudio",
    pageDescription: "Puedes usar las funciones esenciales de desarrollo y guardar localmente sin iniciar sesión. Los datos de invitado no se sincronizan entre dispositivos. Inicia sesión antes de usar la sincronización o restauración en la nube, o de comprar y gestionar un plan de pago.",
    pageStatus: "Planes definidos · Las compras en línea aún no están disponibles",
    billingLabel: "Periodo de facturación", monthlyButton: "Mensual", annualButton: "Anual",
    monthlyDescription: "Se muestran los precios mensuales", annualDescription: "Se muestran los precios anuales (12 meses en un solo pago)",
    freeDescription: "Crea juegos con las funciones esenciales de PStudio, centradas en el lenguaje de programación PS.",
    freeFeatures: ["Herramientas básicas de creación 2D y 3D", "Entorno de desarrollo PS (.ps)", "Gestión local de proyectos y recursos", "Compilación para Web y depuración básica"],
    freePlanNote: "Sin plan anual", comingSoon: "Previsto · Aún no disponible",
    proFeatureHeading: "Funciones adicionales de Pro",
    proFeatures: ["5 GB de almacenamiento en la nube para proyectos y recursos", "Sincronización de proyectos entre dispositivos", "Copias de seguridad en la nube y restauración de proyectos", "Cola de ejecución prioritaria y mayor capacidad de tareas", "Ocultar el logotipo de PStudio en las exportaciones Web compatibles"],
    proPlanNote: "Sin descuento anual. Las funciones y los límites se confirmarán antes del lanzamiento.",
    annualBadge: "20 % de descuento anual", ultraFeatureHeading: "Funciones adicionales y ampliadas de Ultra",
    ultraFeatures: ["30 GB de almacenamiento en la nube para proyectos y recursos", "Mayor retención de copias y más historial de restauración que Pro", "Cola de ejecución de máxima prioridad y mayor capacidad", "Paquetes de shaders para creación avanzada", "Plantillas para RPG, sistemas, UI y eventos", "Acceso anticipado a versiones beta", "Votación de la hoja de ruta", "Inclusión opcional en los créditos de colaboradores"],
    creatorDescription: "Un plan recurrente para apoyar el desarrollo continuo de PStudio.",
    creatorPlanNote: "Plan de apoyo recurrente. Sin descuento anual.",
    donationTitle: "Apoyo puntual",
    donationDescription: "Realiza una contribución voluntaria de una sola vez. Elige el importe en la lista siguiente.",
    donationAmountLabel: "Importe de la contribución", donationPaymentState: "Un solo pago · Próximamente",
    donationCurrencyNote: "Importes orientativos convertidos desde JPY. La moneda y el importe finales se mostrarán cuando se habiliten los pagos.",
    donationSeparationNote: "Es independiente de Creator Support, que es un plan recurrente. El apoyo puntual no inicia una suscripción ni concede funciones o ventajas.",
    footerNote: "Los importes en moneda local son estimaciones basadas en tipos de cambio de referencia. Las compras no estarán disponibles hasta confirmar el procesamiento de pagos, las condiciones de reembolso y cancelación y los avisos legales. El pago anual cubre 12 meses en un solo cargo.",
    fxReady: "Conversión orientativa desde JPY con tipos de referencia del {date}. El cargo final se confirmará al pagar.",
    fxPending: "Consultando tipos de cambio. Mientras tanto, los precios se muestran en JPY.",
    fxUnavailable: "No se pudieron obtener los tipos de cambio. Los importes se muestran en JPY.",
    fxJpy: "Los precios se muestran en yenes japoneses (JPY).",
    annualSummary: "Pago anual: {price} / año",
    annualDiscount: "20 % de descuento anual · Ahorra {savings} al año",
    ultraPlanNote: "El total mensual de 12 meses es {monthly}. El pago anual es {annual} (20 % de descuento; ahorras {savings}). Las funciones, la retención y los límites se confirmarán antes del lanzamiento.",
    freeSuffix: "Gratis", monthlySuffix: "/mes", annualSuffix: "/año"
  },
  fr: {
    pageTitle: "Tarifs PStudio",
    pageDescription: "Vous pouvez utiliser les fonctions essentielles de développement et enregistrer localement sans vous connecter. Les données invité ne sont pas synchronisées entre appareils. Connectez-vous avant d’utiliser la synchronisation ou la restauration Cloud, ou d’acheter et gérer une offre payante.",
    pageStatus: "Offres définies · Les achats en ligne ne sont pas encore disponibles",
    billingLabel: "Période de facturation", monthlyButton: "Mensuel", annualButton: "Annuel",
    monthlyDescription: "Affichage des tarifs mensuels", annualDescription: "Affichage des tarifs annuels (12 mois réglés en une fois)",
    freeDescription: "Créez des jeux avec les fonctions essentielles de PStudio, centrées sur le langage de programmation PS.",
    freeFeatures: ["Outils de création 2D et 3D essentiels", "Environnement de développement PS (.ps)", "Gestion locale des projets et des ressources", "Build Web et débogage de base"],
    freePlanNote: "Pas d’offre annuelle", comingSoon: "Prévu · Pas encore disponible",
    proFeatureHeading: "Fonctions ajoutées avec Pro",
    proFeatures: ["5 Go de stockage cloud pour les projets et ressources", "Synchronisation des projets entre appareils", "Sauvegardes cloud et restauration des projets", "File d’exécution prioritaire et capacité étendue", "Masquer le logo PStudio dans les exports Web compatibles"],
    proPlanNote: "Aucune remise annuelle. Les fonctions et limites seront précisées avant le lancement.",
    annualBadge: "−20 % en annuel", ultraFeatureHeading: "Fonctions ajoutées et étendues avec Ultra",
    ultraFeatures: ["30 Go de stockage cloud pour les projets et ressources", "Conservation et historique de restauration plus longs qu’avec Pro", "File d’exécution prioritaire maximale et capacité étendue", "Packs de shaders pour la création avancée", "Modèles pour RPG, systèmes, UI et événements", "Accès anticipé aux versions bêta", "Vote sur la feuille de route", "Mention facultative dans les crédits des soutiens"],
    creatorDescription: "Une formule récurrente pour soutenir le développement continu de PStudio.",
    creatorPlanNote: "Soutien récurrent. Aucune remise annuelle.",
    donationTitle: "Soutien ponctuel",
    donationDescription: "Effectuez une contribution facultative en un seul versement. Choisissez un montant dans la liste ci-dessous.",
    donationAmountLabel: "Montant de la contribution", donationPaymentState: "Versement unique · Paiements bientôt disponibles",
    donationCurrencyNote: "Montants indicatifs convertis depuis le JPY. La devise et le montant facturés seront indiqués à l’ouverture des paiements.",
    donationSeparationNote: "Cette contribution est distincte de Creator Support, une formule récurrente. Elle ne crée aucun abonnement et ne donne accès à aucune fonction ni avantage.",
    footerNote: "Les montants en devise locale sont des estimations fondées sur des taux de référence. Les achats resteront indisponibles tant que le paiement, les conditions de remboursement et de résiliation et les mentions légales ne seront pas finalisés. Le tarif annuel correspond à 12 mois réglés en une fois.",
    fxReady: "Conversion indicative depuis le JPY avec des taux de référence datés du {date}. Le montant final sera confirmé au paiement.",
    fxPending: "Récupération des taux de change. Les prix restent en JPY en attendant.",
    fxUnavailable: "Impossible de récupérer les taux de change. Les montants sont affichés en JPY.",
    fxJpy: "Les prix sont affichés en yens japonais (JPY).",
    annualSummary: "Paiement annuel : {price} / an",
    annualDiscount: "−20 % en annuel · Économie de {savings} par an",
    ultraPlanNote: "Le total sur 12 mois au tarif mensuel est de {monthly}. Le tarif annuel est de {annual} (−20 %, économie de {savings}). Les fonctions, durées de conservation et limites seront précisées avant le lancement.",
    freeSuffix: "Gratuit", monthlySuffix: "/mois", annualSuffix: "/an"
  },
  ko: {
    pageTitle: "PStudio 요금제",
    pageDescription: "로그인 없이 핵심 게임 개발 기능을 사용하고 이 기기에 저장할 수 있습니다. 게스트 데이터는 기기 간 동기화되지 않습니다. 클라우드 동기화·복원 및 유료 요금제 구매·관리는 먼저 로그인해야 합니다.",
    pageStatus: "요금제 확정 · 온라인 구매 준비 중",
    billingLabel: "결제 주기", monthlyButton: "월간", annualButton: "연간",
    monthlyDescription: "월간 요금을 표시 중", annualDescription: "연간 요금을 표시 중 (12개월 일시 결제)",
    freeDescription: "PS 프로그래밍 언어를 중심으로 PStudio의 기본 게임 개발 기능을 사용할 수 있습니다.",
    freeFeatures: ["기본 2D 및 3D 제작 기능", "PS (.ps) 개발 환경", "로컬 프로젝트 및 에셋 관리", "Web 빌드 및 기본 디버깅"],
    freePlanNote: "연간 요금제 없음", comingSoon: "제공 예정 · 현재 이용할 수 없음",
    proFeatureHeading: "Pro 추가 기능",
    proFeatures: ["클라우드 프로젝트 및 에셋 저장 공간 5GB", "여러 기기 간 프로젝트 동기화", "클라우드 백업 및 프로젝트 복원", "우선 실행 대기열 및 확장된 작업 용량", "지원되는 Web 내보내기에서 PStudio 로고 숨기기"],
    proPlanNote: "연간 할인 없음. 기능과 한도는 출시 전에 확정해 공개합니다.",
    annualBadge: "연간 20% 할인", ultraFeatureHeading: "Ultra 추가 및 확장 기능",
    ultraFeatures: ["클라우드 프로젝트 및 에셋 저장 공간 30GB", "Pro보다 긴 백업 보관 기간과 복원 기록", "최상위 우선 실행 대기열 및 확장된 작업 용량", "고급 제작용 셰이더 팩", "RPG, 시스템, UI 및 이벤트 템플릿", "신기능 베타 사전 이용", "로드맵 투표", "선택 시 후원자 크레딧에 이름 표시"],
    creatorDescription: "PStudio의 지속적인 개발을 지원하는 정기 후원 요금제입니다.",
    creatorPlanNote: "정기 후원 요금제이며 연간 할인은 없습니다.",
    donationTitle: "일회성 후원",
    donationDescription: "한 번만 선택적으로 후원할 수 있습니다. 아래 목록에서 금액을 선택하세요.",
    donationAmountLabel: "후원 금액", donationPaymentState: "일회성 · 결제 기능 준비 중",
    donationCurrencyNote: "JPY 기준 참고 환산 금액입니다. 실제 청구 통화와 금액은 결제 기능 출시 시 안내합니다.",
    donationSeparationNote: "Creator Support 정기 후원과 별개입니다. 일회성 후원은 자동 결제되지 않으며 기능, 혜택 또는 구독이 제공되지 않습니다.",
    footerNote: "현지 통화 금액은 참고 환율에 따른 추정치입니다. 결제 처리, 환불·해지 조건 및 법적 고지가 확정되기 전까지 구매할 수 없습니다. 연간 결제는 12개월분을 한 번에 결제하는 방식입니다.",
    fxReady: "JPY 기준 참고 환율로 환산했습니다 (환율 기준일: {date}). 최종 청구 금액은 결제 시 확인할 수 있습니다.",
    fxPending: "환율을 불러오는 중입니다. 환율을 가져올 때까지 JPY로 표시합니다.",
    fxUnavailable: "환율을 가져오지 못했습니다. 금액은 JPY로 표시합니다.",
    fxJpy: "표시 통화는 일본 엔(JPY)입니다.",
    annualSummary: "연간 결제 {price} / 년",
    annualDiscount: "연간 20% 할인 · 연간 절약 {savings}",
    ultraPlanNote: "월간 결제 12개월 합계는 {monthly}입니다. 연간 결제는 {annual}입니다 (20% 할인, {savings} 절약). 기능, 보관 기간 및 실행 한도는 출시 전에 확정합니다.",
    freeSuffix: "무료", monthlySuffix: "/월", annualSuffix: "/년"
  }
});

export const PRICING_SUPPORTED_LANGUAGES = Object.freeze(Object.keys(PRICING_COPY));

export function getPricingCurrency(language) {
  return PRICING_CURRENCIES[language] || PRICING_CURRENCIES.ja;
}

export function convertJPY(amountJPY, currency, rates) {
  const amount = Number(amountJPY);
  if (!Number.isFinite(amount) || amount < 0) throw new TypeError("JPY amount must be a non-negative finite number.");
  if (currency === "JPY") return amount;
  const rate = Number(rates?.[currency]);
  if (!Number.isFinite(rate) || rate <= 0) throw new RangeError("A positive reference rate is required for " + currency + ".");
  return amount * rate;
}

export function formatCurrency(amount, currency, locale) {
  const value = Number(amount);
  if (!Number.isFinite(value) || value < 0) throw new TypeError("Currency amount must be a non-negative finite number.");
  return new Intl.NumberFormat(locale, { style: "currency", currency, currencyDisplay: "symbol" }).format(value);
}

const FX_URL = "https://api.frankfurter.dev/v2/rates?base=JPY&quotes=USD,CNY,EUR,KRW";
let currentLanguage = "ja";
let activePeriod = "monthly";
let fxRates = null;
let fxDate = null;
let fxStatus = "idle";
let fxPromise = null;
let pricingRoot = null;
let initialized = false;

function interpolate(template, values) {
  return String(template).replace(/\{([a-zA-Z]+)\}/g, (_, key) => String(values[key] ?? ""));
}
function currentCopy() {
  return PRICING_COPY[currentLanguage] || PRICING_COPY.ja;
}
function formatJPYForCurrentLanguage(amountJPY) {
  const config = getPricingCurrency(currentLanguage);
  if (config.currency === "JPY") return formatCurrency(amountJPY, "JPY", config.formatLocale || config.locale);
  const rate = fxRates?.[config.currency];
  if (!Number.isFinite(rate) || rate <= 0) return formatCurrency(amountJPY, "JPY", "en-US");
  return formatCurrency(convertJPY(amountJPY, config.currency, fxRates), config.currency, config.locale);
}
function setText(selector, value) {
  const element = pricingRoot?.querySelector(selector);
  if (element) element.textContent = value;
}
function applyCopy() {
  if (!pricingRoot) return;
  const copy = currentCopy();
  const fields = [
    ["[data-pricing-key='pageTitle']", copy.pageTitle],
    ["[data-pricing-key='pageDescription']", copy.pageDescription],
    ["[data-pricing-key='pageStatus']", copy.pageStatus],
    ["[data-pricing-key='billingLabel']", copy.billingLabel],
    ["[data-pricing-key='monthlyButton']", copy.monthlyButton],
    ["[data-pricing-key='annualButton']", copy.annualButton],
    ["[data-pricing-key='freeDescription']", copy.freeDescription],
    ["[data-pricing-key='freePlanNote']", copy.freePlanNote],
    ["[data-pricing-key='comingSoon']", copy.comingSoon],
    ["[data-pricing-key='proFeatureHeading']", copy.proFeatureHeading],
    ["[data-pricing-key='proPlanNote']", copy.proPlanNote],
    ["[data-pricing-key='annualBadge']", copy.annualBadge],
    ["[data-pricing-key='ultraFeatureHeading']", copy.ultraFeatureHeading],
    ["[data-pricing-key='creatorDescription']", copy.creatorDescription],
    ["[data-pricing-key='creatorPlanNote']", copy.creatorPlanNote],
    ["[data-pricing-key='donationTitle']", copy.donationTitle],
    ["[data-pricing-key='donationDescription']", copy.donationDescription],
    ["[data-pricing-key='donationAmountLabel']", copy.donationAmountLabel],
    ["[data-pricing-key='donationPaymentState']", copy.donationPaymentState],
    ["[data-pricing-key='donationSeparationNote']", copy.donationSeparationNote],
    ["[data-pricing-key='footerNote']", copy.footerNote]
  ];
  for (const [selector, value] of fields) setText(selector, value);
  for (const [selector, values] of [
    ["[data-pricing-list='free']", copy.freeFeatures],
    ["[data-pricing-list='pro']", copy.proFeatures],
    ["[data-pricing-list='ultra']", copy.ultraFeatures]
  ]) {
    const list = pricingRoot.querySelector(selector);
    if (!list) continue;
    const items = Array.from(list.querySelectorAll("li"));
    values.forEach((value, index) => { if (items[index]) items[index].textContent = value; });
  }
  const select = pricingRoot.querySelector("#pricing-donation-amount");
  if (select) select.setAttribute("aria-label", copy.donationAmountLabel);
}
function ensureDonationOptions() {
  if (!pricingRoot) return;
  const select = pricingRoot.querySelector("#pricing-donation-amount");
  if (!select || select.options.length > 0) return;
  const fragment = document.createDocumentFragment();
  for (let amount = 100; amount <= 10000; amount += 100) {
    const option = document.createElement("option");
    option.value = String(amount);
    option.textContent = formatJPYForCurrentLanguage(amount);
    fragment.appendChild(option);
  }
  select.appendChild(fragment);
  select.value = "1000";
}
function updateDonationOptions() {
  const select = pricingRoot?.querySelector("#pricing-donation-amount");
  if (!select) return;
  for (const option of Array.from(select.options)) option.textContent = formatJPYForCurrentLanguage(Number(option.value));
  const range = pricingRoot.querySelector("[data-pricing-donation-range]");
  if (range) range.textContent = formatJPYForCurrentLanguage(100) + "〜" + formatJPYForCurrentLanguage(10000);
}
function renderPricing() {
  if (!pricingRoot) return;
  const copy = currentCopy();
  const config = getPricingCurrency(currentLanguage);
  const rateAvailable = config.currency === "JPY" || Number.isFinite(fxRates?.[config.currency]);
  const displayCurrency = rateAvailable ? config.currency : "JPY";
  pricingRoot.dataset.currency = displayCurrency;
  pricingRoot.dataset.requestedCurrency = config.currency;
  pricingRoot.dataset.fxStatus = config.currency === "JPY" ? "base" : fxStatus;

  for (const price of Array.from(pricingRoot.querySelectorAll(".pricing-price[data-monthly-jpy]"))) {
    const monthlyJPY = Number(price.dataset.monthlyJpy);
    const annualJPY = price.dataset.annualJpy === undefined ? null : Number(price.dataset.annualJpy);
    const value = price.querySelector(".pricing-price-value");
    const period = price.querySelector(".pricing-price-period");
    if (!value || !period) continue;
    const useAnnual = activePeriod === "annual" && annualJPY !== null;
    value.textContent = formatJPYForCurrentLanguage(useAnnual ? annualJPY : monthlyJPY);
    period.textContent = monthlyJPY === 0 ? copy.freeSuffix : (useAnnual ? copy.annualSuffix : copy.monthlySuffix);
  }
  for (const summary of Array.from(pricingRoot.querySelectorAll("[data-pricing-annual-summary]"))) {
    const amount = Number(summary.dataset.annualSummaryJpy);
    summary.textContent = interpolate(copy.annualSummary, { price: formatJPYForCurrentLanguage(amount) });
    summary.hidden = activePeriod === "annual";
  }
  const discount = pricingRoot.querySelector("[data-pricing-annual-only]");
  if (discount) {
    discount.textContent = interpolate(copy.annualDiscount, { savings: formatJPYForCurrentLanguage(3600) });
    discount.hidden = activePeriod !== "annual";
  }
  const ultraNote = pricingRoot.querySelector("[data-pricing-ultra-note]");
  if (ultraNote) ultraNote.textContent = interpolate(copy.ultraPlanNote, {
    monthly: formatJPYForCurrentLanguage(18000),
    annual: formatJPYForCurrentLanguage(14400),
    savings: formatJPYForCurrentLanguage(3600)
  });

  const description = pricingRoot.querySelector("[data-pricing-key='billingDescription']");
  if (description) description.textContent = activePeriod === "annual" ? copy.annualDescription : copy.monthlyDescription;
  const currencyNote = pricingRoot.querySelector("[data-pricing-key='donationCurrencyNote']");
  if (currencyNote) {
    if (config.currency === "JPY") currencyNote.textContent = copy.fxJpy;
    else if (rateAvailable) currencyNote.textContent = interpolate(copy.fxReady, { date: fxDate || "latest" });
    else if (fxStatus === "unavailable") currencyNote.textContent = copy.fxUnavailable;
    else currencyNote.textContent = copy.fxPending;
  }
  updateDonationOptions();
}
function setBillingPeriod(period) {
  activePeriod = period === "annual" ? "annual" : "monthly";
  if (!pricingRoot) return;
  pricingRoot.dataset.billingPeriod = activePeriod;
  for (const button of Array.from(pricingRoot.querySelectorAll("[data-billing-period]"))) {
    const selected = button.dataset.billingPeriod === activePeriod;
    button.classList.toggle("active", selected);
    button.setAttribute("aria-pressed", String(selected));
  }
  renderPricing();
}
function ensureInitialized() {
  if (initialized || typeof document === "undefined") return;
  pricingRoot = document.getElementById("page-plans");
  if (!pricingRoot) return;
  initialized = true;
  ensureDonationOptions();
  for (const button of Array.from(pricingRoot.querySelectorAll("[data-billing-period]"))) {
    button.addEventListener("click", () => setBillingPeriod(button.dataset.billingPeriod));
  }
  setBillingPeriod(pricingRoot.dataset.billingPeriod || "monthly");
}
function loadReferenceRates() {
  if (fxRates) return Promise.resolve(fxRates);
  if (fxPromise) return fxPromise;
  fxStatus = "loading";
  renderPricing();
  fxPromise = fetch(FX_URL, { headers: { Accept: "application/json" } })
    .then(response => {
      if (!response.ok) throw new Error("Reference-rate service returned HTTP " + response.status);
      return response.json();
    })
    .then(rows => {
      if (!Array.isArray(rows)) throw new TypeError("Reference-rate response must be an array.");
      const rates = {};
      const dates = [];
      for (const row of rows) {
        const quote = String(row?.quote || "").toUpperCase();
        const rate = Number(row?.rate);
        if (quote && Number.isFinite(rate) && rate > 0) rates[quote] = rate;
        if (typeof row?.date === "string") dates.push(row.date);
      }
      for (const currency of ["USD", "CNY", "EUR", "KRW"]) {
        if (!Number.isFinite(rates[currency])) throw new Error("Missing reference rate for " + currency);
      }
      fxRates = rates;
      fxDate = dates.sort().at(-1) || null;
      fxStatus = "ready";
      return fxRates;
    })
    .catch(() => {
      fxRates = null;
      fxStatus = "unavailable";
      return null;
    })
    .then(result => {
      renderPricing();
      return result;
    });
  return fxPromise;
}
export function setPricingLanguage(language) {
  if (!PRICING_COPY[language]) return false;
  currentLanguage = language;
  ensureInitialized();
  if (!pricingRoot) return false;
  ensureDonationOptions();
  applyCopy();
  renderPricing();
  if (getPricingCurrency(language).currency !== "JPY" && !fxRates && fxStatus === "idle") loadReferenceRates();
  return true;
}
export function initializePStudioPricing() {
  ensureInitialized();
  if (!pricingRoot) return false;
  setPricingLanguage(currentLanguage);
  return true;
}
if (typeof window !== "undefined" && typeof document !== "undefined") {
  window.PStudioPricing = Object.freeze({
    setLanguage: setPricingLanguage,
    setBillingPeriod,
    initialize: initializePStudioPricing
  });
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initializePStudioPricing, { once: true });
  else initializePStudioPricing();
}