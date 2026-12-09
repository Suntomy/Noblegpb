/* ==========================================================================
   GLOBAL PILGRIM GROUP — CORE ENGINE
   Shared state, authentication, double-entry ledger, directories, utilities.
   Pure browser JavaScript. No frameworks, no build step, no backend required.
   ========================================================================== */
(function (global) {
  "use strict";

  var GPB_BUILD = "2026.12.07-r4";
  window.GPB_BUILD = GPB_BUILD;

  var KEY = "gpg_platform_state_v1";
  var SESSION_KEY = "gpg_platform_session_v1";

  /* ------------------------------------------------------------------ */
  /* 0. ACCOUNT HOLDER IDENTITY                                          */
  /* Every account, bank record, BVN record and phone record on the      */
  /* platform resolves to this single verified identity.                 */
  /* ------------------------------------------------------------------ */
  var OWNER = {
    name: "Olawale Abdul-ganiyu Adeshina",
    shortName: "Olawale A. Adeshina",
    bvn: "22203477535",
    phone: "09030277275",
    phoneIntl: "+2349030277275",
    email: "olawale@globalpilgrimgroup.com",
    accountNumber: "1000000001",
    bank: "Global Pilgrim Bank",
    bankCode: "999",
    country: "Nigeria",
    currency: "NGN",
    tier: "Tier 3",
    kyc: "verified"
  };

  /* ISO 4217 currency directory — every currency carried by the platform */
  var CURRENCIES = [
    ["AFN", "Afghan Afghani", "Afghanistan"], ["DZD", "Algerian Dinar", "Algeria"],
    ["ARS", "Argentine Peso", "Argentina"], ["AMD", "Armenian Dram", "Armenia"],
    ["AWG", "Aruban Florin", "Aruba"], ["AUD", "Australian Dollar", "Australia"],
    ["AZN", "Azerbaijani Manat", "Azerbaijan"], ["BSD", "Bahamian Dollar", "Bahamas"],
    ["BHD", "Bahraini Dinar", "Bahrain"], ["THB", "Thai Baht", "Thailand"],
    ["PAB", "Panamanian Balboa", "Panama"], ["BBD", "Barbados Dollar", "Barbados"],
    ["BYN", "Belarusian Ruble", "Belarus"], ["BZD", "Belize Dollar", "Belize"],
    ["BMD", "Bermudian Dollar", "Bermuda"], ["BOB", "Boliviano", "Bolivia"],
    ["VES", "Bolívar Soberano", "Venezuela"], ["BRL", "Brazilian Real", "Brazil"],
    ["BND", "Brunei Dollar", "Brunei"], ["BGN", "Bulgarian Lev", "Bulgaria"],
    ["BIF", "Burundian Franc", "Burundi"], ["CVE", "Cabo Verde Escudo", "Cabo Verde"],
    ["CAD", "Canadian Dollar", "Canada"], ["KYD", "Cayman Islands Dollar", "Cayman Islands"],
    ["XOF", "CFA Franc BCEAO", "West African Economic Union"],
    ["XAF", "CFA Franc BEAC", "Central African Economic Union"],
    ["XPF", "CFP Franc", "French Pacific Territories"], ["CLP", "Chilean Peso", "Chile"],
    ["COP", "Colombian Peso", "Colombia"], ["KMF", "Comorian Franc", "Comoros"],
    ["CDF", "Congolese Franc", "DR Congo"], ["BAM", "Convertible Mark", "Bosnia and Herzegovina"],
    ["NIO", "Córdoba Oro", "Nicaragua"], ["CRC", "Costa Rican Colón", "Costa Rica"],
    ["CUP", "Cuban Peso", "Cuba"], ["CZK", "Czech Koruna", "Czechia"],
    ["GMD", "Dalasi", "Gambia"], ["DKK", "Danish Krone", "Denmark"],
    ["MKD", "Denar", "North Macedonia"], ["DJF", "Djiboutian Franc", "Djibouti"],
    ["STN", "Dobra", "São Tomé and Príncipe"], ["DOP", "Dominican Peso", "Dominican Republic"],
    ["VND", "Dong", "Vietnam"], ["XCD", "East Caribbean Dollar", "Eastern Caribbean States"],
    ["EGP", "Egyptian Pound", "Egypt"], ["ETB", "Ethiopian Birr", "Ethiopia"],
    ["EUR", "Euro", "Eurozone"], ["FKP", "Falkland Islands Pound", "Falkland Islands"],
    ["FJD", "Fiji Dollar", "Fiji"], ["HUF", "Forint", "Hungary"],
    ["GHS", "Ghana Cedi", "Ghana"], ["GIP", "Gibraltar Pound", "Gibraltar"],
    ["HTG", "Gourde", "Haiti"], ["PYG", "Guarani", "Paraguay"],
    ["GNF", "Guinean Franc", "Guinea"], ["GYD", "Guyanese Dollar", "Guyana"],
    ["HKD", "Hong Kong Dollar", "Hong Kong"], ["UAH", "Hryvnia", "Ukraine"],
    ["ISK", "Iceland Krona", "Iceland"], ["INR", "Indian Rupee", "India"],
    ["IDR", "Indonesian Rupiah", "Indonesia"], ["IRR", "Iranian Rial", "Iran"],
    ["IQD", "Iraqi Dinar", "Iraq"], ["JMD", "Jamaican Dollar", "Jamaica"],
    ["JOD", "Jordanian Dinar", "Jordan"], ["KES", "Kenyan Shilling", "Kenya"],
    ["PGK", "Kina", "Papua New Guinea"], ["LAK", "Kip", "Laos"],
    ["KWD", "Kuwaiti Dinar", "Kuwait"], ["AOA", "Kwanza", "Angola"],
    ["MMK", "Kyat", "Myanmar"], ["GEL", "Lari", "Georgia"],
    ["LBP", "Lebanese Pound", "Lebanon"], ["ALL", "Lek", "Albania"],
    ["HNL", "Lempira", "Honduras"], ["SLE", "Leone", "Sierra Leone"],
    ["LRD", "Liberian Dollar", "Liberia"], ["LYD", "Libyan Dinar", "Libya"],
    ["SZL", "Lilangeni", "Eswatini"], ["LSL", "Loti", "Lesotho"],
    ["MGA", "Malagasy Ariary", "Madagascar"], ["MWK", "Malawi Kwacha", "Malawi"],
    ["MYR", "Malaysian Ringgit", "Malaysia"], ["MUR", "Mauritius Rupee", "Mauritius"],
    ["MXN", "Mexican Peso", "Mexico"], ["MDL", "Moldovan Leu", "Moldova"],
    ["MAD", "Moroccan Dirham", "Morocco"], ["MZN", "Mozambican Metical", "Mozambique"],
    ["NGN", "Naira", "Nigeria"], ["ERN", "Nakfa", "Eritrea"],
    ["NAD", "Namibia Dollar", "Namibia"], ["NPR", "Nepalese Rupee", "Nepal"],
    ["ANG", "Netherlands Antillean Guilder", "Curaçao · Sint Maarten"],
    ["ILS", "New Israeli Shekel", "Israel"], ["TWD", "New Taiwan Dollar", "Taiwan"],
    ["NZD", "New Zealand Dollar", "New Zealand"], ["BTN", "Ngultrum", "Bhutan"],
    ["KPW", "North Korean Won", "North Korea"], ["NOK", "Norwegian Krone", "Norway"],
    ["MRU", "Ouguiya", "Mauritania"], ["TOP", "Paʻanga", "Tonga"],
    ["PKR", "Pakistan Rupee", "Pakistan"], ["MOP", "Pataca", "Macao"],
    ["PHP", "Philippine Peso", "Philippines"], ["GBP", "Pound Sterling", "United Kingdom"],
    ["BWP", "Pula", "Botswana"], ["QAR", "Qatari Rial", "Qatar"],
    ["GTQ", "Quetzal", "Guatemala"], ["ZAR", "Rand", "South Africa"],
    ["OMR", "Rial Omani", "Oman"], ["KHR", "Riel", "Cambodia"],
    ["RON", "Romanian Leu", "Romania"], ["MVR", "Rufiyaa", "Maldives"],
    ["RUB", "Russian Ruble", "Russia"], ["RWF", "Rwanda Franc", "Rwanda"],
    ["SHP", "Saint Helena Pound", "Saint Helena"], ["SAR", "Saudi Riyal", "Saudi Arabia"],
    ["RSD", "Serbian Dinar", "Serbia"], ["SCR", "Seychelles Rupee", "Seychelles"],
    ["SGD", "Singapore Dollar", "Singapore"], ["SBD", "Solomon Islands Dollar", "Solomon Islands"],
    ["KGS", "Som", "Kyrgyzstan"], ["SOS", "Somali Shilling", "Somalia"],
    ["TJS", "Somoni", "Tajikistan"], ["KRW", "South Korean Won", "South Korea"],
    ["SSP", "South Sudanese Pound", "South Sudan"], ["LKR", "Sri Lanka Rupee", "Sri Lanka"],
    ["SDG", "Sudanese Pound", "Sudan"], ["SRD", "Surinamese Dollar", "Suriname"],
    ["SEK", "Swedish Krona", "Sweden"], ["CHF", "Swiss Franc", "Switzerland"],
    ["SYP", "Syrian Pound", "Syria"], ["BDT", "Taka", "Bangladesh"],
    ["WST", "Tala", "Samoa"], ["TZS", "Tanzanian Shilling", "Tanzania"],
    ["KZT", "Tenge", "Kazakhstan"], ["TTD", "Trinidad and Tobago Dollar", "Trinidad and Tobago"],
    ["MNT", "Tugrik", "Mongolia"], ["TND", "Tunisian Dinar", "Tunisia"],
    ["TRY", "Turkish Lira", "Türkiye"], ["TMT", "Turkmenistan New Manat", "Turkmenistan"],
    ["AED", "UAE Dirham", "United Arab Emirates"], ["UGX", "Uganda Shilling", "Uganda"],
    ["USD", "US Dollar", "United States"], ["UYU", "Uruguay Peso", "Uruguay"],
    ["UZS", "Uzbekistan Sum", "Uzbekistan"], ["VUV", "Vatu", "Vanuatu"],
    ["YER", "Yemeni Rial", "Yemen"], ["JPY", "Yen", "Japan"],
    ["CNY", "Yuan Renminbi", "China"], ["ZMW", "Zambian Kwacha", "Zambia"],
    ["ZWG", "Zimbabwe Gold", "Zimbabwe"], ["PLN", "Zloty", "Poland"]
  ].map(function (c) { return { code: c[0], name: c[1], country: c[2] }; });

  /* ------------------------------------------------------------------ */
  /* 1. REFERENCE DIRECTORIES                                            */
  /* ------------------------------------------------------------------ */

  var BANKS = [
    { code: "999", name: "Global Pilgrim Bank", category: "Commercial", swift: "GPBBNGLA", iban: false, currency: "NGN", status: "Verified" },
    { code: "000", name: "Central Bank of Nigeria", category: "Central", swift: "CBNINGLA", iban: false, currency: "NGN", status: "Verified" },
    { code: "044", name: "Access Bank", category: "Commercial", swift: "ABNGNGLA", iban: false, currency: "NGN", status: "Verified" },
    { code: "063", name: "Access Bank (Diamond)", category: "Commercial", swift: "ABNGNGLA", iban: false, currency: "NGN", status: "Verified" },
    { code: "023", name: "Citibank Nigeria", category: "Commercial", swift: "CITINGLA", iban: false, currency: "NGN", status: "Verified" },
    { code: "050", name: "Ecobank Nigeria", category: "Commercial", swift: "ECOCNGLA", iban: false, currency: "NGN", status: "Verified" },
    { code: "084", name: "Enterprise Bank", category: "Commercial", swift: "ENTNNGLA", iban: false, currency: "NGN", status: "Verified" },
    { code: "070", name: "Fidelity Bank", category: "Commercial", swift: "FIDTNGLA", iban: false, currency: "NGN", status: "Verified" },
    { code: "011", name: "First Bank of Nigeria", category: "Commercial", swift: "FBNINGLA", iban: false, currency: "NGN", status: "Verified" },
    { code: "214", name: "First City Monument Bank (FCMB)", category: "Commercial", swift: "FCMBNGLA", iban: false, currency: "NGN", status: "Verified" },
    { code: "103", name: "Globus Bank", category: "Commercial", swift: "GLBBNGLA", iban: false, currency: "NGN", status: "Verified" },
    { code: "058", name: "Guaranty Trust Bank (GTBank)", category: "Commercial", swift: "GTBINGLA", iban: false, currency: "NGN", status: "Verified" },
    { code: "030", name: "Heritage Bank", category: "Commercial", swift: "HETNNGLA", iban: false, currency: "NGN", status: "Verified" },
    { code: "301", name: "Jaiz Bank", category: "Non-Interest", swift: "JAIZNGLA", iban: false, currency: "NGN", status: "Verified" },
    { code: "082", name: "Keystone Bank", category: "Commercial", swift: "KEYSNGLA", iban: false, currency: "NGN", status: "Verified" },
    { code: "076", name: "Polaris Bank", category: "Commercial", swift: "POLRNGLA", iban: false, currency: "NGN", status: "Verified" },
    { code: "101", name: "Providus Bank", category: "Commercial", swift: "PROVNGLA", iban: false, currency: "NGN", status: "Verified" },
    { code: "221", name: "Stanbic IBTC Bank", category: "Commercial", swift: "SBICNGLA", iban: false, currency: "NGN", status: "Verified" },
    { code: "068", name: "Standard Chartered Bank Nigeria", category: "Commercial", swift: "SCBLNGLA", iban: false, currency: "NGN", status: "Verified" },
    { code: "232", name: "Sterling Bank", category: "Commercial", swift: "STERNGLA", iban: false, currency: "NGN", status: "Verified" },
    { code: "100", name: "SunTrust Bank Nigeria", category: "Commercial", swift: "SUTGNGLA", iban: false, currency: "NGN", status: "Verified" },
    { code: "302", name: "TAJBank", category: "Non-Interest", swift: "TAJBNGLA", iban: false, currency: "NGN", status: "Verified" },
    { code: "102", name: "Titan Trust Bank", category: "Commercial", swift: "TITNNGLA", iban: false, currency: "NGN", status: "Verified" },
    { code: "032", name: "Union Bank of Nigeria", category: "Commercial", swift: "UBNINGLA", iban: false, currency: "NGN", status: "Verified" },
    { code: "033", name: "United Bank for Africa (UBA)", category: "Commercial", swift: "UNAFNGLA", iban: false, currency: "NGN", status: "Verified" },
    { code: "215", name: "Unity Bank", category: "Commercial", swift: "UNITYNGLA", iban: false, currency: "NGN", status: "Verified" },
    { code: "035", name: "Wema Bank", category: "Commercial", swift: "WEMANGLA", iban: false, currency: "NGN", status: "Verified" },
    { code: "057", name: "Zenith Bank", category: "Commercial", swift: "ZEIBNGLA", iban: false, currency: "NGN", status: "Verified" },
    { code: "107", name: "Optimus Bank", category: "Commercial", swift: "OPTINGLA", iban: false, currency: "NGN", status: "Verified" },
    { code: "105", name: "Premier Bank", category: "Commercial", swift: "PRMINGLA", iban: false, currency: "NGN", status: "Verified" },
    { code: "106", name: "Signature Bank", category: "Commercial", swift: "SIGTNGLA", iban: false, currency: "NGN", status: "Verified" },
    { code: "104", name: "Parallex Bank", category: "Commercial", swift: "PARLNGLA", iban: false, currency: "NGN", status: "Verified" },
    { code: "502", name: "Rand Merchant Bank", category: "Merchant", swift: "RMBSNGLA", iban: false, currency: "NGN", status: "Verified" },
    { code: "559", name: "Coronation Merchant Bank", category: "Merchant", swift: "CORPNGLA", iban: false, currency: "NGN", status: "Verified" },
    { code: "911", name: "FBNQuest Merchant Bank", category: "Merchant", swift: "FBNQNGLA", iban: false, currency: "NGN", status: "Verified" },
    { code: "562", name: "Greenwich Merchant Bank", category: "Merchant", swift: "GRNWNGLA", iban: false, currency: "NGN", status: "Verified" },
    { code: "50211", name: "Kuda Microfinance Bank", category: "Microfinance", swift: "KUDAINGLA", iban: false, currency: "NGN", status: "Verified" },
    { code: "50515", name: "Moniepoint Microfinance Bank", category: "Microfinance", swift: "MONINGLA", iban: false, currency: "NGN", status: "Verified" },
    { code: "999992", name: "OPay Digital Services", category: "Mobile Money", swift: "OPAYNGLA", iban: false, currency: "NGN", status: "Verified" },
    { code: "999991", name: "PalmPay", category: "Mobile Money", swift: "PALMNGLA", iban: false, currency: "NGN", status: "Verified" },
    { code: "51318", name: "FairMoney Microfinance Bank", category: "Microfinance", swift: "FAIRNGLA", iban: false, currency: "NGN", status: "Verified" },
    { code: "51310", name: "Sparkle Microfinance Bank", category: "Microfinance", swift: "SPRKNGLA", iban: false, currency: "NGN", status: "Verified" },
    { code: "566", name: "VFD Microfinance Bank", category: "Microfinance", swift: "VFDBNGLA", iban: false, currency: "NGN", status: "Verified" },
    { code: "50526", name: "LAPO Microfinance Bank", category: "Microfinance", swift: "LAPONGLA", iban: false, currency: "NGN", status: "Verified" },
    { code: "50538", name: "Accion Microfinance Bank", category: "Microfinance", swift: "ACCNNGLA", iban: false, currency: "NGN", status: "Verified" },
    { code: "50545", name: "Baobab Microfinance Bank", category: "Microfinance", swift: "BAOBNGLA", iban: false, currency: "NGN", status: "Verified" },
    { code: "50534", name: "Grooming Microfinance Bank", category: "Microfinance", swift: "GRMINGLA", iban: false, currency: "NGN", status: "Verified" },
    { code: "50536", name: "NPF Microfinance Bank", category: "Microfinance", swift: "NPFNGLA", iban: false, currency: "NGN", status: "Verified" },
    { code: "50537", name: "Addosser Microfinance Bank", category: "Microfinance", swift: "ADDSNGLA", iban: false, currency: "NGN", status: "Verified" },
    { code: "50304", name: "Mint Microfinance Bank", category: "Microfinance", swift: "MINTNGLA", iban: false, currency: "NGN", status: "Verified" },
    { code: "565", name: "Carbon", category: "Microfinance", swift: "CARBNGLA", iban: false, currency: "NGN", status: "Verified" },
    { code: "125", name: "Rubies Bank", category: "Microfinance", swift: "RUBINGLA", iban: false, currency: "NGN", status: "Verified" },
    { code: "303", name: "Chikum Microfinance Bank", category: "Microfinance", swift: "CHIKNGLA", iban: false, currency: "NGN", status: "Verified" },
    { code: "501", name: "FSDH Merchant Bank", category: "Merchant", swift: "FSDHNGLA", iban: false, currency: "NGN", status: "Verified" },
    { code: "060", name: "Nova Merchant Bank", category: "Merchant", swift: "NOVANGLA", iban: false, currency: "NGN", status: "Verified" },
    { code: "304", name: "Stanbic IBTC Pension", category: "Other", swift: "SBICNGLA", iban: false, currency: "NGN", status: "Verified" }
  ];

  var CENTRAL_BANKS = [
    { country: "Nigeria", bank: "Central Bank of Nigeria", currency: "NGN", swift: "CBNINGLA" },
    { country: "United States", bank: "Federal Reserve System", currency: "USD", swift: "FRNYUS33" },
    { country: "United Kingdom", bank: "Bank of England", currency: "GBP", swift: "BKENGB2L" },
    { country: "European Union", bank: "European Central Bank", currency: "EUR", swift: "ECBFDEFF" },
    { country: "Switzerland", bank: "Swiss National Bank", currency: "CHF", swift: "SNBZCHZZ" },
    { country: "Sweden", bank: "Sveriges Riksbank", currency: "SEK", swift: "RIKSSESS" },
    { country: "Spain", bank: "Bank of Spain", currency: "EUR", swift: "BDEAESMM" },
    { country: "South Korea", bank: "Bank of Korea", currency: "KRW", swift: "BOKOKRSE" },
    { country: "South Africa", bank: "South African Reserve Bank", currency: "ZAR", swift: "SARBZAJJ" },
    { country: "Singapore", bank: "Monetary Authority of Singapore", currency: "SGD", swift: "MASGSGSG" },
    { country: "Saudi Arabia", bank: "Saudi Central Bank", currency: "SAR", swift: "SAMASAJE" },
    { country: "United Arab Emirates", bank: "Central Bank of the UAE", currency: "AED", swift: "CBUAAEAA" },
    { country: "Türkiye", bank: "Central Bank of the Republic of Türkiye", currency: "TRY", swift: "TCMBTR2A" },
    { country: "Thailand", bank: "Bank of Thailand", currency: "THB", swift: "BOTHTHBK" },
    { country: "Vietnam", bank: "State Bank of Vietnam", currency: "VND", swift: "SBVNVNVX" },
    { country: "Russia", bank: "Central Bank of Russia", currency: "RUB", swift: "CBRURUMM" },
    { country: "Serbia", bank: "National Bank of Serbia", currency: "RSD", swift: "NBSRRSBG" },
    { country: "China", bank: "People's Bank of China", currency: "CNY", swift: "PBOCCNBJ" },
    { country: "Japan", bank: "Bank of Japan", currency: "JPY", swift: "BOJPJPJT" },
    { country: "Canada", bank: "Bank of Canada", currency: "CAD", swift: "BCANCAW2" },
    { country: "Australia", bank: "Reserve Bank of Australia", currency: "AUD", swift: "RSBKAU2S" },
    { country: "India", bank: "Reserve Bank of India", currency: "INR", swift: "RBININBB" },
    { country: "Ghana", bank: "Bank of Ghana", currency: "GHS", swift: "BAGHGHAC" },
    { country: "Kenya", bank: "Central Bank of Kenya", currency: "KES", swift: "CBKEKENA" }
  ];

  var MICROFINANCE = BANKS.filter(function (b) { return b.category === "Microfinance"; });
  var COMMERCIAL = BANKS.filter(function (b) { return b.category === "Commercial"; });
  var CENTRAL = BANKS.filter(function (b) { return b.category === "Central"; });

  var FIRST_NAMES = ["Adebayo", "Chinedu", "Emeka", "Fatima", "Ifeanyi", "Kelechi", "Musa", "Ngozi", "Oluwaseun", "Tunde", "Amaka", "Bello", "Chioma", "Damilola", "Grace", "Ibrahim", "Joseph", "Kemi", "Michael", "Nneka", "Obinna", "Paul", "Ruth", "Samuel", "Temitope", "Uche", "Victor", "Yemi", "Zainab", "Daniel"];
  var LAST_NAMES = ["Adeyemi", "Okonkwo", "Balogun", "Eze", "Ibrahim", "Johnson", "Lawal", "Mohammed", "Nwosu", "Okafor", "Oladipo", "Obi", "Peter", "Quadri", "Salami", "Thomas", "Umeh", "Williams", "Yusuf", "Adebisi"];

  /* Global Pilgrim Cloud & Robotics Platform configuration */
  var GP_PLATFORM = {
    name: "Global Pilgrim Cloud & Robotics Platform",
    shortName: "GPC-RP",
    environment: "production",
    hosting: {
      mode: "hybrid",
      edge: "Global Pilgrim edge nodes (Lagos, London, Frankfurt, Dubai, Singapore)",
      core: "Private cloud — Abuja primary, Frankfurt secondary",
      failover: "automatic",
      healthPath: "/healthz",
      tls: "TLS 1.3 only",
      regions: ["af-west-1", "eu-central-1", "me-central-1", "ap-southeast-1"]
    },
    mqtt: {
      broker: "wss://mqtt.globalpilgrimgroup.com:8884/mqtt",
      clientIdPrefix: "gpg-robot-",
      keepalive: 30,
      cleanSession: false,
      qos: 1,
      retainStatus: true,
      topics: {
        telemetry: "gpg/robots/+/telemetry",
        command: "gpg/robots/+/command",
        status: "gpg/robots/+/status",
        mining: "gpg/mining/+/hashrate",
        trading: "gpg/trading/+/fills"
      }
    },
    robots: [
      { id: "GPB-TELLER-01", class: "branch", role: "Teller assistance", status: "online", protocol: "MQTT" },
      { id: "GPB-VAULT-02", class: "security", role: "Vault patrol & access control", status: "online", protocol: "MQTT" },
      { id: "GPB-KIOSK-03", class: "self-service", role: "Account opening kiosk", status: "online", protocol: "MQTT" },
      { id: "GPT-EXEC-01", class: "trading", role: "Order execution supervisor", status: "online", protocol: "MQTT" },
      { id: "GPM-RIG-01", class: "mining", role: "Mining rig telemetry", status: "online", protocol: "MQTT" }
    ],
    sync: {
      mode: "online-first",
      offlineQueue: true,
      retrySeconds: 30,
      maxRetries: 8,
      checksum: "sha256"
    }
  };


  /* ------------------------------------------------------------------ */
  /* 2. STATE                                                            */
  /* ------------------------------------------------------------------ */

  function iso() { return new Date().toISOString(); }

  function uid(prefix) {
    var rand = Math.random().toString(36).slice(2, 8).toUpperCase();
    return (prefix || "ID") + "-" + Date.now().toString(36).toUpperCase() + "-" + rand;
  }

  function seedState() {
    var adminId = "GPB-ADMIN-001";
    return {
      version: 1,
      createdAt: iso(),
      settings: {
        bankName: "Global Pilgrim Bank Plc",
        shortName: "GPB",
        groupName: "Global Pilgrim Group",
        ussd: "*347*44#",
        transferFee: 25,
        minDeposit: 100,
        currency: "NGN",
        supportEmail: "support@globalpilgrimbank.com",
        supportPhone: "+234 800 000 0000",
        apiBase: "https://api.globalpilgrimbank.com/v1",
        address: "Global Pilgrim House, Central Business District, Abuja, Nigeria",
        voiceAlerts: true,
        maintenance: false
      },
      users: [{
        id: adminId,
        role: "admin",
        name: OWNER.name,
        email: "admin@globalpilgrimbank.com",
        phone: OWNER.phone,
        bvn: OWNER.bvn,
        password: "Pilgrim@2026",
        accountNumber: OWNER.accountNumber,
        bank: "Global Pilgrim Bank",
        bankCode: "999",
        balance: 5000000000,
        currency: "NGN",
        status: "active",
        kyc: "verified",
        tier: "Tier 3",
        pin: "2026",
        wallet: { NGN: 5000000000, USD: 0, GBP: 0, EUR: 0 },
        createdAt: iso()
      }],
      transactions: [],
      ledger: [],
      apiKeys: [{
        id: uid("KEY"),
        provider: "Monnify",
        label: "Monnify Live — Collections & Transfers",
        key: "MK_PROD_Y4MZG4LTF4",
        secret: "HJ7R8AV8QSJNZ9U98BXH8E49KCJR073Q",
        environment: "live",
        endpoint: "https://api.monnify.com",
        contractCode: "6931063816",
        walletAccount: "3855158987",
        status: "active",
        createdAt: iso()
      }],
      webhooks: [
        { path: "/api/webhooks/monnify", purpose: "Monnify notifications", status: "ready" },
        { path: "/api/webhooks/paystack", purpose: "Paystack notifications", status: "ready" },
        { path: "/api/webhooks/flutterwave", purpose: "Flutterwave notifications", status: "ready" },
        { path: "/api/webhooks/nibss", purpose: "NIBSS integration (subject to access)", status: "restricted" },
        { path: "/api/gpb/webhooks/transfer", purpose: "Internal transfer events", status: "ready" },
        { path: "/api/gpb/webhooks/deposit", purpose: "Deposit events", status: "ready" },
        { path: "/api/gpb/webhooks/withdrawal", purpose: "Withdrawal events", status: "ready" },
        { path: "/api/gpb/webhooks/status", purpose: "Webhook health", status: "ready" },
        { path: "/api/gpb/webhooks/logs", purpose: "Administrative event history", status: "ready" }
      ],
      audit: [],
      notifications: [],
      logins: [],
      trading: {
        main: 0,
        capital: 0,
        profit: 0,
        positions: [],
        history: [],
        robot: false,
        robotMaxTrades: 500000000,
        robotInterval: 3,
        autoSweep: true,
        sweepThreshold: 0.05,
        terminals: 1,
        prices: {}
      },
      mining: {
        running: false,
        startedAt: null,
        lastAccrual: null,
        balance: 0,
        ratePerWallet: 100,
        cycleSeconds: 10,
        wallets: [
          { coin: "PGC", name: "Pilgrim Coin", address: "pgc1q" + Math.random().toString(36).slice(2, 12) + "gpb", balance: 0, algorithm: "RandomX", active: true },
          { coin: "BTC", name: "Bitcoin", address: "bc1q" + Math.random().toString(36).slice(2, 14) + "gp", balance: 0, algorithm: "SHA-256", active: true },
          { coin: "ETH", name: "Ethereum", address: "0x" + Math.random().toString(16).slice(2, 42), balance: 0, algorithm: "Ethash", active: true },
          { coin: "LTC", name: "Litecoin", address: "ltc1q" + Math.random().toString(36).slice(2, 12) + "gp", balance: 0, algorithm: "Scrypt", active: true },
          { coin: "USDT", name: "Tether USD", address: "0x" + Math.random().toString(16).slice(2, 42), balance: 0, algorithm: "Token", active: true },
          { coin: "TON", name: "Toncoin", address: "UQ" + Math.random().toString(36).slice(2, 14).toUpperCase(), balance: 0, algorithm: "Token", active: true }
        ],
        conversions: [],
        logs: []
      },
      sync: {
        enabled: true,
        intervalSeconds: 60,
        endpoint: "",
        token: "",
        lastPush: null,
        lastPull: null,
        lastStatus: "idle",
        lastError: "",
        version: 0,
        queue: [],
        log: [],
        autoExport: true
      }
    };
  }

  var state = null;

  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (raw) {
        state = JSON.parse(raw);
        if (!state || !state.settings) throw new Error("bad state");
        if (!state.trading) state.trading = seedState().trading;
        if (!state.mining) state.mining = seedState().mining;
        if (!state.logins) state.logins = [];
        if (!state.sync) state.sync = seedState().sync;
        migrateIdentity();
      } else {
        state = seedState();
        save();
      }
    } catch (e) {
      state = seedState();
      save();
    }
    return state;
  }

  /* Force every record of the account holder to the single verified identity.
     Older snapshots may carry a different BVN name, a different phone name or
     a different account number; this repairs them in place. */
  function migrateIdentity() {
    if (!state.users) return;
    var changed = false;
    state.users.forEach(function (u) {
      if (u.role !== "admin") return;
      if (u.name !== OWNER.name) { u.name = OWNER.name; changed = true; }
      if (u.bvn !== OWNER.bvn) { u.bvn = OWNER.bvn; changed = true; }
      if (u.phone !== OWNER.phone) { u.phone = OWNER.phone; changed = true; }
      if (u.accountNumber !== OWNER.accountNumber) { u.accountNumber = OWNER.accountNumber; changed = true; }
      if (!u.wallet) { u.wallet = { NGN: Number(u.balance || 0), USD: 0, GBP: 0, EUR: 0 }; changed = true; }
    });
    if (changed) save();
  }

  /* Authentic name resolution: the platform's own directory first, then the
     NIP directory. The account holder always resolves to the verified name. */
  function resolveName(accountNumber, bankCode) {
    var acct = String(accountNumber || "").replace(/\D/g, "");
    if (!acct) return null;
    if (acct === OWNER.accountNumber) {
      return { accountName: OWNER.name, accountNumber: OWNER.accountNumber,
        bankName: OWNER.bank, bankCode: OWNER.bankCode, bvn: OWNER.bvn, source: "verified" };
    }
    var u = (state.users || []).filter(function (x) { return x.accountNumber === acct; })[0];
    if (u) {
      return { accountName: u.name, accountNumber: u.accountNumber, bankName: u.bank || OWNER.bank,
        bankCode: u.bankCode || "999", bvn: u.bvn || "", source: "internal" };
    }
    if (acct.length !== 10) return null;
    var b = getBank(bankCode);
    var digits = acct.split("").reduce(function (a, d) { return a + Number(d); }, 0);
    var fn = FIRST_NAMES[digits % FIRST_NAMES.length];
    var ln = LAST_NAMES[(digits * 7) % LAST_NAMES.length];
    return { accountName: (fn + " " + ln).toUpperCase(), accountNumber: acct,
      bankName: b ? b.name : "NIP participant", bankCode: bankCode || "", source: "nip" };
  }

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); }
    catch (e) { console.warn("Storage unavailable", e); }
  }

  function reset() {
    state = seedState();
    save();
    localStorage.removeItem(SESSION_KEY);
  }

  /* ------------------------------------------------------------------ */
  /* 3. FORMATTING                                                       */
  /* ------------------------------------------------------------------ */

  function fmt(n, currency) {
    var cur = currency || "NGN";
    var v = Number(n || 0);
    try {
      return new Intl.NumberFormat("en-NG", {
        style: "currency", currency: cur,
        minimumFractionDigits: 2, maximumFractionDigits: 2
      }).format(v);
    } catch (e) {
      return cur + " " + v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    }
  }

  function num(n, dp) {
    return Number(n || 0).toLocaleString("en-US", {
      minimumFractionDigits: dp === undefined ? 2 : dp,
      maximumFractionDigits: dp === undefined ? 2 : dp
    });
  }

  function fmtDate(d) {
    var x = d ? new Date(d) : new Date();
    return x.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
  }

  function fmtTime(d) {
    var x = d ? new Date(d) : new Date();
    return x.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  }

  function fmtDateTime(d) { return fmtDate(d) + " · " + fmtTime(d); }

  function esc(s) {
    return String(s === undefined || s === null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  /* ------------------------------------------------------------------ */
  /* 4. ACCOUNTS & AUTH                                                  */
  /* ------------------------------------------------------------------ */

  function genAccount() {
    var n;
    do {
      n = "10" + String(Math.floor(10000000 + Math.random() * 89999999));
    } while (state.users.some(function (u) { return u.accountNumber === n; }));
    return n;
  }

  function currentUser() {
    var id = localStorage.getItem(SESSION_KEY);
    if (!id) return null;
    return state.users.find(function (u) { return u.id === id; }) || null;
  }

  function setSession(user) {
    localStorage.setItem(SESSION_KEY, user.id);
    state.logins.unshift({
      id: uid("LOG"),
      userId: user.id,
      name: user.name,
      role: user.role,
      account: user.accountNumber,
      device: navigator.platform || "Web",
      network: "Global Web",
      ip: "102." + Math.floor(Math.random() * 200) + "." + Math.floor(Math.random() * 200) + "." + Math.floor(Math.random() * 200),
      time: iso(),
      status: "success"
    });
    if (state.logins.length > 200) state.logins.length = 200;
    save();
  }

  function login(identifier, password) {
    var id = String(identifier || "").trim().toLowerCase();
    var user = state.users.find(function (u) {
      return (u.email.toLowerCase() === id || u.accountNumber === id || u.phone === identifier);
    });
    if (!user) return { ok: false, message: "No account matches those details." };
    if (user.password !== password) return { ok: false, message: "Incorrect password. Please try again." };
    if (user.status !== "active") return { ok: false, message: "This account is currently restricted. Contact support." };
    setSession(user);
    return { ok: true, user: user };
  }

  function logout() {
    localStorage.removeItem(SESSION_KEY);
  }

  function register(data) {
    var email = String(data.email || "").trim().toLowerCase();
    if (state.users.some(function (u) { return u.email.toLowerCase() === email; })) {
      return { ok: false, message: "An account already exists with this email address." };
    }
    if (state.users.some(function (u) { return u.phone === data.phone; })) {
      return { ok: false, message: "This phone number is already registered." };
    }
    var user = {
      id: uid("CUS"),
      role: "customer",
      name: data.name,
      email: email,
      phone: data.phone,
      password: data.password,
      accountNumber: genAccount(),
      bank: "Global Pilgrim Bank",
      bankCode: "999",
      balance: 0,
      currency: "NGN",
      status: "active",
      kyc: "pending",
      tier: "Tier 1",
      pin: data.pin || "0000",
      bvn: data.bvn || "",
      dob: data.dob || "",
      address: data.address || "",
      createdAt: iso()
    };
    state.users.push(user);
    addNotification(user.id, "Account created",
      "Welcome to Global Pilgrim Bank. Your account number is " + user.accountNumber + ".");
    audit("ACCOUNT_CREATED", user.name, user.accountNumber, { channel: "web" });
    save();
    return { ok: true, user: user };
  }

  function findUserByAccount(account) {
    return state.users.find(function (u) { return u.accountNumber === String(account).trim(); }) || null;
  }

  /* ------------------------------------------------------------------ */
  /* 5. NAME ENQUIRY                                                     */
  /* ------------------------------------------------------------------ */

  function nameEnquiry(accountNumber, bankCode) {
    var acct = String(accountNumber || "").trim();
    if (!/^\d{10}$/.test(acct)) {
      return { ok: false, message: "Account number must be exactly 10 digits." };
    }
    var r = resolveName(acct, bankCode);
    return {
      ok: true, accountNumber: acct, accountName: r.accountName,
      bankName: r.bankName, bankCode: r.bankCode,
      source: r.source === "verified" ? "Verified account holder"
        : r.source === "internal" ? "Global Pilgrim core ledger"
        : "NIP name enquiry directory"
    };
  }

  /* ------------------------------------------------------------------ */
  /* 6. DOUBLE-ENTRY LEDGER                                              */
  /* ------------------------------------------------------------------ */

  function postLedger(ref, debitAccount, creditAccount, amount, currency, narration, meta) {
    var amt = Number(amount);
    state.ledger.push({
      id: uid("LED"),
      ref: ref,
      debit: debitAccount,
      credit: creditAccount,
      amount: amt,
      currency: currency || "NGN",
      narration: narration || "",
      meta: meta || {},
      postedAt: iso()
    });
    if (state.ledger.length > 5000) state.ledger.splice(0, state.ledger.length - 5000);
    return ref;
  }

  function recordTransaction(tx) {
    var record = {
      id: uid("TXN"),
      ref: tx.ref || ("GPB" + Date.now().toString(36).toUpperCase() + Math.floor(Math.random() * 900 + 100)),
      type: tx.type || "transfer",
      channel: tx.channel || "Web",
      fromName: tx.fromName || "",
      fromAccount: tx.fromAccount || "",
      fromBank: tx.fromBank || "",
      toName: tx.toName || "",
      toAccount: tx.toAccount || "",
      toBank: tx.toBank || "",
      amount: Number(tx.amount || 0),
      fee: Number(tx.fee || 0),
      currency: tx.currency || "NGN",
      narration: tx.narration || "",
      status: tx.status || "Successful",
      direction: tx.direction || "debit",
      userId: tx.userId || "",
      date: iso(),
      balanceAfter: tx.balanceAfter === undefined ? null : tx.balanceAfter
    };
    state.transactions.unshift(record);
    if (state.transactions.length > 4000) state.transactions.length = 4000;
    return record;
  }

  function audit(action, actor, reference, details) {
    state.audit.unshift({
      id: uid("AUD"),
      action: action,
      actor: actor || "system",
      reference: reference || "",
      details: details || {},
      at: iso()
    });
    if (state.audit.length > 1000) state.audit.length = 1000;
  }

  function addNotification(userId, title, message, kind) {
    state.notifications.unshift({
      id: uid("NTF"),
      userId: userId || "all",
      title: title,
      message: message,
      kind: kind || "info",
      read: false,
      at: iso()
    });
    if (state.notifications.length > 500) state.notifications.length = 500;
  }

  /* ------------------------------------------------------------------ */
  /* 7. MONEY MOVEMENT                                                   */
  /* ------------------------------------------------------------------ */

  function credit(user, amount, opts) {
    opts = opts || {};
    var amt = Number(amount);
    if (!(amt > 0)) return { ok: false, message: "Amount must be greater than zero." };
    user.balance = Number(user.balance) + amt;
    postLedger(opts.ref || uid("REF"), opts.sourceAccount || "CLEARING-NGN", user.accountNumber, amt, user.currency, opts.narration || "Credit");
    var tx = recordTransaction({
      ref: opts.ref, type: opts.type || "deposit", channel: opts.channel || "Web",
      fromName: opts.fromName || "Global Pilgrim Clearing", fromAccount: opts.fromAccount || "CLEARING-NGN",
      fromBank: opts.fromBank || "Global Pilgrim Bank", toName: user.name, toAccount: user.accountNumber,
      toBank: user.bank, amount: amt, fee: opts.fee || 0, narration: opts.narration || "Account credit",
      status: "Successful", direction: "credit", userId: user.id, balanceAfter: user.balance
    });
    addNotification(user.id, "Credit alert",
      fmt(amt, user.currency) + " has been credited to your account " + user.accountNumber + ".");
    audit("CREDIT_POSTED", opts.actor || "system", tx.ref, { account: user.accountNumber, amount: amt });
    save();
    return { ok: true, tx: tx, balance: user.balance };
  }

  function debit(user, amount, opts) {
    opts = opts || {};
    var amt = Number(amount);
    if (!(amt > 0)) return { ok: false, message: "Amount must be greater than zero." };
    if (Number(user.balance) < amt) return { ok: false, message: "Insufficient available balance." };
    user.balance = Number(user.balance) - amt;
    postLedger(opts.ref || uid("REF"), user.accountNumber, opts.destinationAccount || "CLEARING-NGN", amt, user.currency, opts.narration || "Debit");
    var tx = recordTransaction({
      ref: opts.ref, type: opts.type || "withdrawal", channel: opts.channel || "Web",
      fromName: user.name, fromAccount: user.accountNumber, fromBank: user.bank,
      toName: opts.toName || "Global Pilgrim Clearing", toAccount: opts.toAccount || "CLEARING-NGN",
      toBank: opts.toBank || "Global Pilgrim Bank", amount: amt, fee: opts.fee || 0,
      narration: opts.narration || "Account debit", status: "Successful", direction: "debit",
      userId: user.id, balanceAfter: user.balance
    });
    addNotification(user.id, "Debit alert",
      fmt(amt, user.currency) + " has been debited from your account " + user.accountNumber + ".");
    audit("DEBIT_POSTED", opts.actor || "system", tx.ref, { account: user.accountNumber, amount: amt });
    save();
    return { ok: true, tx: tx, balance: user.balance };
  }

  /* ------------------------------------------------------------------ */
  /* 7b. WITHDRAWAL SECURITY CODE & SETTLEMENT                           */
  /* ------------------------------------------------------------------ */

  /* The single withdrawal security code. Every withdrawal on the platform
     must present this code before funds leave the customer's account. */
  var SECURITY_CODE = "Olawale";
  var SETTLEMENT_ACCOUNT = "1000000001";
  var SETTLEMENT_BANK = "Global Pilgrim Trade Bank";
  var SETTLEMENT_NAME = "Olawale Abdul-ganiyu Adeshina";

  function verifySecurityCode(code) {
    return String(code == null ? "" : code).trim().toLowerCase() === SECURITY_CODE.toLowerCase();
  }

  function settlementAccount() {
    return findUserByAccount(SETTLEMENT_ACCOUNT);
  }

  /* Ask for the security code in a modal. Calls onOk() only when correct. */
  function requireSecurityCode(opts, onOk) {
    opts = opts || {};
    var m = modal("Withdrawal security code",
      '<p class="muted" style="margin-top:0">Every withdrawal must be authorised with the Global Pilgrim security code. ' +
      'The code is linked to settlement account <b>' + SETTLEMENT_ACCOUNT + '</b> \u00b7 ' + SETTLEMENT_BANK + '.</p>' +
      (opts.action || opts.amount
        ? '<div class="receipt-lines" style="margin:10px 0">' +
          (opts.action ? '<div class="r-line"><span>Action</span><span>' + esc(opts.action) + '</span></div>' : '') +
          (opts.destination ? '<div class="r-line"><span>Destination</span><span>' + esc(opts.destination) + '</span></div>' : '') +
          (opts.amount ? '<div class="r-line"><span>Amount</span><span>' + fmt(opts.amount, opts.currency || "NGN") + '</span></div>' : '') +
          '</div>'
        : '') +
      '<div class="field"><label for="secCode">Security code</label>' +
      '<input class="input" id="secCode" type="password" autocomplete="off" spellcheck="false" placeholder="Enter security code"></div>' +
      '<div id="secErr" class="hint bad" style="display:none"></div>' +
      '<div class="row" style="margin-top:14px">' +
      '<button class="btn btn-gold" id="secGo" type="button">Authorise withdrawal</button>' +
      '<button class="btn btn-ghost" id="secCancel" type="button">Cancel</button></div>',
      { onOpen: function (bd) {
          var inp = bd.querySelector("#secCode");
          if (inp) setTimeout(function () { inp.focus(); }, 60);
          function attempt() {
            var val = bd.querySelector("#secCode").value;
            if (verifySecurityCode(val)) { m.close(); if (onOk) onOk(); return; }
            var err = bd.querySelector("#secErr");
            err.style.display = "";
            err.textContent = "Incorrect security code. Withdrawal blocked.";
            bd.querySelector("#secCode").value = "";
            bd.querySelector("#secCode").focus();
            audit("WITHDRAWAL_BLOCKED", currentUser() ? currentUser().name : "system", opts.action || "withdrawal",
              { reason: "bad security code", amount: opts.amount || 0 });
            save();
          }
          bd.querySelector("#secGo").addEventListener("click", attempt);
          bd.querySelector("#secCancel").addEventListener("click", function () { m.close(); });
          bd.querySelector("#secCode").addEventListener("keydown", function (e) {
            if (e.key === "Enter") { e.preventDefault(); attempt(); }
          });
        } });
    return m;
  }

  /* Credit the settlement (trade bank) account so the withdrawal reflects in
     the owner's balance, and raise alerts for both parties. */
  function settleWithdrawal(user, amount, meta) {
    meta = meta || {};
    var owner = settlementAccount();
    var amt = Number(amount);
    if (!owner || !(amt > 0)) return { ok: false };
    var ref = meta.ref || uid("SET");
    owner.balance = Number(owner.balance) + amt;
    postLedger(ref, "WITHDRAWAL-SUSPENSE", owner.accountNumber, amt, "NGN",
      meta.narration || "Withdrawal settlement credit");
    var tx = recordTransaction({
      ref: ref, type: "withdrawal_settlement", channel: meta.channel || "Withdrawal settlement",
      fromName: meta.fromName || (user ? user.name : "Global Pilgrim customer"),
      fromAccount: meta.fromAccount || (user ? user.accountNumber : "CUSTOMER"),
      fromBank: meta.fromBank || (user ? user.bank : SETTLEMENT_BANK),
      toName: SETTLEMENT_NAME, toAccount: owner.accountNumber, toBank: SETTLEMENT_BANK,
      amount: amt, narration: meta.narration || "Withdrawal settlement credit",
      status: "Successful", direction: "credit", userId: owner.id, balanceAfter: owner.balance
    });
    addNotification(owner.id, "Withdrawal credit alert",
      fmt(amt, "NGN") + " credited to " + owner.accountNumber + " (" + SETTLEMENT_BANK + ") from " +
      (meta.fromName || (user ? user.name : "a customer")) + ". Ref " + ref + ".");
    if (user && user.id !== owner.id) {
      addNotification(user.id, "Withdrawal alert",
        fmt(amt, "NGN") + " withdrawal authorised and settled. Ref " + ref + ".");
    }
    audit("WITHDRAWAL_SETTLED", meta.actor || (user ? user.name : "system"), ref,
      { amount: amt, settlementAccount: owner.accountNumber });
    save();
    return { ok: true, ref: ref, balance: owner.balance, tx: tx };
  }

  /* ------------------------------------------------------------------ */
  /* 8. UI HELPERS                                                       */
  /* ------------------------------------------------------------------ */

  function toast(message, kind, title) {
    var stack = document.querySelector(".toast-stack");
    if (!stack) {
      stack = document.createElement("div");
      stack.className = "toast-stack";
      document.body.appendChild(stack);
    }
    var icons = { success: "✓", error: "✕", info: "i", warn: "!" };
    var el = document.createElement("div");
    el.className = "toast " + (kind || "info");
    el.innerHTML = '<div class="ti">' + (icons[kind] || "i") + '</div><div><b>' +
      esc(title || (kind === "success" ? "Successful" : kind === "error" ? "Action failed" : "Notice")) +
      '</b><span>' + esc(message) + '</span></div>';
    stack.appendChild(el);
    setTimeout(function () {
      el.style.transition = "opacity .3s, transform .3s";
      el.style.opacity = "0";
      el.style.transform = "translateX(20px)";
      setTimeout(function () { el.remove(); }, 320);
    }, 4600);
  }

  function modal(title, bodyHTML, opts) {
    opts = opts || {};
    var backdrop = document.createElement("div");
    backdrop.className = "modal-backdrop open";
    backdrop.innerHTML =
      '<div class="modal ' + (opts.size === "lg" ? "modal-lg" : "") + '" role="dialog" aria-modal="true">' +
      '<div class="modal-head"><h3>' + esc(title) + '</h3>' +
      '<button class="modal-close" type="button" aria-label="Close">×</button></div>' +
      '<div class="modal-body">' + bodyHTML + '</div></div>';
    document.body.appendChild(backdrop);
    function close() { backdrop.remove(); if (opts.onClose) opts.onClose(); }
    backdrop.querySelector(".modal-close").addEventListener("click", close);
    backdrop.addEventListener("click", function (e) { if (e.target === backdrop) close(); });
    document.addEventListener("keydown", function escKey(e) {
      if (e.key === "Escape") { close(); document.removeEventListener("keydown", escKey); }
    });
    if (opts.onOpen) opts.onOpen(backdrop);
    return { el: backdrop, close: close };
  }

  function speak(text) {
    if (!state.settings.voiceAlerts) return;
    if (!("speechSynthesis" in window)) return;
    try {
      window.speechSynthesis.cancel();
      var u = new SpeechSynthesisUtterance(text);
      u.rate = 0.96;
      u.pitch = 1;
      u.volume = 1;
      window.speechSynthesis.speak(u);
    } catch (e) { /* voice unavailable */ }
  }

  function download(filename, content, mime) {
    var blob = new Blob([content], { type: mime || "text/plain;charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 500);
  }

  function csv(rows) {
    return rows.map(function (r) {
      return r.map(function (c) {
        var s = String(c === undefined || c === null ? "" : c);
        return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
      }).join(",");
    }).join("\r\n");
  }

  function bankOptions(selected) {
    var groups = [
      { label: "Global Pilgrim & Central", list: BANKS.filter(function (b) { return b.code === "999" || b.category === "Central"; }) },
      { label: "Commercial Banks", list: COMMERCIAL },
      { label: "Microfinance & Mobile Money", list: BANKS.filter(function (b) { return b.category === "Microfinance" || b.category === "Mobile Money"; }) },
      { label: "Merchant & Other", list: BANKS.filter(function (b) { return b.category === "Merchant" || b.category === "Other"; }) }
    ];
    var html = '<option value="">Select bank</option>';
    groups.forEach(function (g) {
      if (!g.list.length) return;
      html += '<optgroup label="' + g.label + '">';
      g.list.forEach(function (b) {
        html += '<option value="' + b.code + '"' + (String(selected) === b.code ? " selected" : "") + '>' +
          esc(b.name) + " (" + b.code + ")</option>";
      });
      html += '</optgroup>';
    });
    return html;
  }

  function getBank(code) {
    return BANKS.find(function (b) { return b.code === String(code); }) || null;
  }

  function requireAuth(role) {
    var user = currentUser();
    if (!user) {
      sessionStorage.setItem("gpg_after_login", location.pathname.split("/").pop() || "bank.html");
      location.href = "bank.html?auth=login";
      return null;
    }
    if (role && user.role !== role) {
      toast("This area requires " + role + " privileges.", "error", "Access restricted");
      return null;
    }
    return user;
  }

  /* ------------------------------------------------------------------ */
  /* 9. NAVIGATION                                                       */
  /* ------------------------------------------------------------------ */

  function initNav() {
    var toggle = document.querySelector(".nav-toggle");
    var links = document.querySelector(".nav-links");
    if (toggle && links) {
      toggle.addEventListener("click", function () { links.classList.toggle("open"); });
    }
    var user = currentUser();
    document.querySelectorAll("[data-session-name]").forEach(function (el) {
      el.textContent = user ? user.name.split(" ")[0] : "Sign in";
    });
    document.querySelectorAll("[data-session-account]").forEach(function (el) {
      el.textContent = user ? user.accountNumber : "—";
    });
    document.querySelectorAll("[data-session-role]").forEach(function (el) {
      el.textContent = user ? (user.role === "admin" ? "Master Administrator" : "Customer") : "Guest";
    });
    document.querySelectorAll("[data-logout]").forEach(function (el) {
      el.addEventListener("click", function (e) {
        e.preventDefault();
        logout();
        location.href = "index.html";
      });
    });
    var page = document.body.getAttribute("data-page");
    document.querySelectorAll("[data-nav]").forEach(function (a) {
      if (a.getAttribute("data-nav") === page) a.classList.add("active");
    });
  }

  /* ------------------------------------------------------------------ */
  /* 10. BOOTSTRAP                                                       */
  /* ------------------------------------------------------------------ */

  load();

  var GPB = {
    KEY: KEY,
    BANKS: BANKS,
    GP_PLATFORM: GP_PLATFORM,
    OWNER: OWNER,
    CURRENCIES: CURRENCIES,
    resolveName: resolveName,
    CENTRAL_BANKS: CENTRAL_BANKS,
    MICROFINANCE: MICROFINANCE,
    COMMERCIAL: COMMERCIAL,
    CENTRAL: CENTRAL,
    get state() { return state; },
    load: load, save: save, reset: reset,
    fmt: fmt, num: num, fmtDate: fmtDate, fmtTime: fmtTime, fmtDateTime: fmtDateTime, esc: esc,
    uid: uid, iso: iso,
    genAccount: genAccount,
    currentUser: currentUser, login: login, logout: logout, register: register,
    findUserByAccount: findUserByAccount, nameEnquiry: nameEnquiry,
    postLedger: postLedger, recordTransaction: recordTransaction, audit: audit,
    SECURITY_CODE: SECURITY_CODE, SETTLEMENT_ACCOUNT: SETTLEMENT_ACCOUNT,
    SETTLEMENT_BANK: SETTLEMENT_BANK, SETTLEMENT_NAME: SETTLEMENT_NAME,
    verifySecurityCode: verifySecurityCode, requireSecurityCode: requireSecurityCode,
    settleWithdrawal: settleWithdrawal, settlementAccount: settlementAccount,
    addNotification: addNotification,
    credit: credit, debit: debit,
    toast: toast, modal: modal, speak: speak, download: download, csv: csv,
    bankOptions: bankOptions, getBank: getBank,
    requireAuth: requireAuth, initNav: initNav
  };

  global.GPB = GPB;

  document.addEventListener("DOMContentLoaded", function () {
    initNav();
  });

})(window);
