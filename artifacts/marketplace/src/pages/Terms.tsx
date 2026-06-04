import { useState } from 'react';
import { ArrowLeft, FileText, Shield, Lock } from 'lucide-react';
import { useLocation } from 'wouter';
import { cn } from '@/lib/utils';

type Tab = 'buyer' | 'seller' | 'privacy';

const TABS: { id: Tab; label: string; icon: typeof FileText }[] = [
  { id: 'buyer', label: "Buyer T&C", icon: FileText },
  { id: 'seller', label: "Seller T&C", icon: Shield },
  { id: 'privacy', label: "Privacy Policy", icon: Lock },
];

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mb-6">
      <h3 className="text-base font-semibold text-foreground mb-2">{title}</h3>
      <div className="text-sm text-muted-foreground space-y-2 leading-relaxed">{children}</div>
    </div>
  );
}

function BuyerTerms() {
  return (
    <div>
      <p className="text-xs text-muted-foreground mb-4">Last updated: June 2025 · Effective immediately upon account creation</p>

      <Section title="1. Introduction & Acceptance">
        <p>Welcome to TYT Marketplace ("Platform", "we", "us", "our"). By creating an account, browsing, or purchasing on the Platform, you ("Buyer") agree to be legally bound by these Buyer Terms and Conditions. If you do not agree, you must not use the Platform.</p>
        <p>These terms apply to all users who access the Platform as a buyer, including guest browsers. We reserve the right to modify these terms at any time, and continued use constitutes acceptance of any changes.</p>
      </Section>

      <Section title="2. Eligibility">
        <p>You must be at least 18 years of age to make purchases on the Platform. By using the Platform you represent and warrant that you are 18 or older. Persons under 18 may use the Platform only with verifiable parental consent.</p>
        <p>You must not have been previously suspended or banned from the Platform. Creating multiple accounts to evade bans is strictly prohibited and will result in permanent removal.</p>
      </Section>

      <Section title="3. Account Security">
        <p><strong>Device Verification:</strong> When you sign in from a new device, we require email OTP (one-time password) verification. This step is mandatory and cannot be skipped to protect your account from unauthorized access.</p>
        <p><strong>Account Responsibility:</strong> You are solely responsible for maintaining the confidentiality of your credentials. You must notify us immediately at support@tytmarketplace.com if you suspect unauthorized access.</p>
        <p><strong>Device Limit:</strong> A maximum of 2 accounts may be registered per device fingerprint. This policy protects sellers and the integrity of our marketplace.</p>
      </Section>

      <Section title="4. Purchases & Payments">
        <p><strong>Payment Methods:</strong> Purchases are processed via PayPal (USD). You agree to provide accurate payment information and authorize the transaction at checkout.</p>
        <p><strong>Pricing:</strong> All prices displayed are set by individual sellers. We display prices in your detected or selected local currency for convenience — final charges are processed in USD via PayPal. Exchange rates may apply.</p>
        <p><strong>Order Confirmation:</strong> An order is confirmed only after successful payment capture. We will send a confirmation notification to your registered email.</p>
        <p><strong>Platform Fee:</strong> A 10% platform fee is deducted from the seller's payout. Buyers pay the listed price with no additional hidden fees.</p>
        <p><strong>Failed Payments:</strong> If a payment fails after authorization, you will be notified and the order will be cancelled. No funds will be charged for failed payments.</p>
      </Section>

      <Section title="5. Order Fulfillment & Shipping">
        <p>Delivery timelines, shipping costs, and methods are determined by the individual seller. Once an order is placed, sellers have 3 business days to confirm and begin processing.</p>
        <p>TYT Marketplace is not responsible for delays caused by third-party couriers, customs clearance, or force majeure events. Tracking information, where available, will be shared via the Orders section.</p>
      </Section>

      <Section title="6. Returns & Refunds">
        <p>Each seller sets their own return policy (e.g., no returns, 7-day returns, exchange only). Review the seller's policy on the product page before purchasing.</p>
        <p>If an item is materially different from its description, arrives damaged, or is not received within the agreed timeframe, you may raise a dispute. Disputes must be filed within 30 days of the expected delivery date.</p>
        <p><strong>Refund Process:</strong> Approved refunds are issued to your original payment method within 5–10 business days. TYT Marketplace reserves the right to mediate disputes and make final decisions on refunds.</p>
      </Section>

      <Section title="7. Prohibited Purchases">
        <p>You may not purchase items that are illegal in your jurisdiction, including but not limited to: controlled substances, weapons, stolen goods, counterfeit items, or items that infringe intellectual property rights. Purchasing such items will result in immediate account suspension and may be reported to law enforcement.</p>
      </Section>

      <Section title="8. Communication">
        <p>All communication with sellers must be conducted through the Platform's in-app messaging system. Sharing personal contact details (phone numbers, external email) to circumvent the Platform's protections is prohibited and may result in account suspension.</p>
        <p>Messages are monitored by our AI moderation system for safety. Content that violates our community standards will be automatically flagged and may result in account action.</p>
      </Section>

      <Section title="9. Ratings & Reviews">
        <p>After a completed order, you may leave a review and rating for the seller. Reviews must be honest, factual, and based on your actual experience. Fake reviews, review manipulation, or reviews containing personal attacks, hate speech, or false information are prohibited and will be removed.</p>
      </Section>

      <Section title="10. Privacy & Data">
        <p>We collect and process your personal data as described in our Privacy Policy. By using the Platform, you consent to such processing. Your data is never sold to third parties for marketing purposes.</p>
      </Section>

      <Section title="11. Limitation of Liability">
        <p>TYT Marketplace acts as an intermediary marketplace and is not a party to transactions between buyers and sellers. To the maximum extent permitted by law, we are not liable for: product quality, seller misrepresentations, shipping damages, or losses arising from fraudulent seller activity.</p>
        <p>Our total liability to you shall not exceed the amount you paid for the disputed transaction.</p>
      </Section>

      <Section title="12. Dispute Resolution">
        <p>Disputes will first be handled through our in-platform resolution process. If unresolved, disputes will be subject to binding arbitration in accordance with applicable laws in the jurisdiction of our registered office. Class action lawsuits are waived to the extent permitted by law.</p>
      </Section>

      <Section title="13. Termination">
        <p>We reserve the right to suspend or terminate your account at any time for violations of these terms, fraudulent activity, or behavior harmful to other users. You may delete your account at any time through the Settings page.</p>
      </Section>

      <Section title="14. Contact">
        <p>For buyer support: support@tytmarketplace.com | disputes@tytmarketplace.com</p>
      </Section>
    </div>
  );
}

function SellerTerms() {
  return (
    <div>
      <p className="text-xs text-muted-foreground mb-4">Last updated: June 2025 · These terms govern all seller activity on the Platform</p>

      <Section title="1. Introduction & Seller Agreement">
        <p>By listing a product on TYT Marketplace, you ("Seller") enter into a binding agreement with TYT Marketplace and agree to these Seller Terms and Conditions in addition to our general Terms of Service and Privacy Policy.</p>
        <p>You represent that you have full authority to sell the listed items and that doing so does not violate any law, regulation, or third-party rights.</p>
      </Section>

      <Section title="2. Eligibility to Sell">
        <p>Sellers must be at least 18 years of age. You must provide accurate personal information and, where requested, complete identity verification (KYC) before withdrawing funds. Businesses must be legally registered entities in their jurisdiction.</p>
        <p>We reserve the right to require additional verification at any time and to refuse selling privileges without prior notice.</p>
      </Section>

      <Section title="3. Listing Requirements">
        <p><strong>Accuracy:</strong> All product listings must be accurate, complete, and not misleading. Title, description, condition, price, and images must truthfully represent the item.</p>
        <p><strong>Images:</strong> You may upload up to 10 images per product. Images must be your own or properly licensed. Stock photos misrepresenting the actual item are prohibited.</p>
        <p><strong>Pricing:</strong> Prices must be set in INR and are stored in our system accordingly. Prices are displayed to buyers in their local currency using live exchange rates. You agree that currency fluctuations may affect the displayed price but the INR amount is binding.</p>
        <p><strong>Listing Limit:</strong> Free accounts may have up to 5 active listings at any time. This limit may be increased for verified sellers or via premium features.</p>
      </Section>

      <Section title="4. Prohibited Items">
        <p>The following categories of items are strictly prohibited on the Platform:</p>
        <ul className="list-disc list-inside space-y-1 ml-2">
          <li>Illegal goods of any kind (drugs, weapons, explosives, etc.)</li>
          <li>Counterfeit, replica, or trademark-infringing goods</li>
          <li>Stolen property or items obtained through illegal means</li>
          <li>Adult content, pornography, or sexually explicit material</li>
          <li>Items promoting hate, discrimination, or violence</li>
          <li>Live animals, endangered species products, or illegal wildlife products</li>
          <li>Prescription medications, controlled substances, or medical devices</li>
          <li>Financial instruments, securities, or investment products</li>
          <li>Personal data, hacked accounts, or unauthorized software</li>
          <li>Items that infringe any third-party intellectual property rights</li>
        </ul>
        <p className="mt-2">Listing prohibited items will result in immediate removal of the listing, account suspension, forfeiture of any wallet balance, and potential reporting to authorities.</p>
      </Section>

      <Section title="5. AI Content Moderation">
        <p>All product listings and messages are automatically reviewed by our AI moderation system (powered by Groq/LLaMA). The AI may:</p>
        <ul className="list-disc list-inside space-y-1 ml-2">
          <li>Flag listings for policy violations</li>
          <li>Remove listings that contain prohibited content</li>
          <li>Issue warnings for borderline content</li>
          <li>Suspend accounts for serious or repeated violations</li>
        </ul>
        <p className="mt-2">AI decisions may be appealed through our Appeals system. Human admins review all AI-escalated cases within 3 business days.</p>
      </Section>

      <Section title="6. Orders & Fulfillment">
        <p><strong>Acceptance:</strong> When a buyer places an order and payment is confirmed, you are obligated to fulfill the order as described.</p>
        <p><strong>Processing Time:</strong> You must confirm and begin processing orders within 3 business days of payment confirmation.</p>
        <p><strong>Shipping:</strong> You must provide accurate shipping information and, where applicable, a tracking number. Failure to fulfill orders will result in automatic refunds and may result in account suspension.</p>
        <p><strong>Stock:</strong> You are responsible for maintaining accurate stock counts. Accepting orders for out-of-stock items and then cancelling is a violation of these terms.</p>
      </Section>

      <Section title="7. Platform Fee & Payments">
        <p><strong>Fee Structure:</strong> TYT Marketplace charges a 10% platform fee on all successful sales. This fee is automatically deducted from your payout.</p>
        <p><strong>Wallet:</strong> Your earnings (90% of sale price after fee) are credited to your TYT Wallet upon order completion. You may use wallet funds to boost listings or withdraw via PayPal.</p>
        <p><strong>Withdrawals:</strong> Minimum withdrawal is $5 USD. Withdrawals are processed via PayPal and require a verified PayPal email address. Processing time is 2–5 business days. An additional 10% fee applies to withdrawals.</p>
        <p><strong>Wallet Top-ups:</strong> You may top up your wallet via Paystack (UPI, cards, net banking) in INR to fund listing boosts. Minimum top-up is ₹100.</p>
        <p><strong>Tax Compliance:</strong> You are solely responsible for reporting and paying all applicable taxes on your sales. TYT Marketplace may provide transaction records upon request but does not file taxes on your behalf.</p>
      </Section>

      <Section title="8. Boost & Promotions">
        <p>You may boost your listings using wallet funds. Boost tiers range from Starter (₹99, 24h) to Ultimate (₹4,999, 60 days). Boost fees are non-refundable once applied. Boosted listings receive enhanced placement in search results, category feeds, and promotional emails.</p>
        <p>Boost pricing is displayed in your selected display currency but is always charged in INR from your wallet balance.</p>
      </Section>

      <Section title="9. Returns & Disputes">
        <p>You must honor the return policy you set on each listing. Buyers may raise disputes within 30 days of expected delivery. In dispute resolution, TYT Marketplace's decision is final. If a refund is granted, the amount is deducted from your wallet balance.</p>
      </Section>

      <Section title="10. Seller Verification (KYC)">
        <p>To withdraw wallet funds above certain thresholds, you may be required to complete identity verification (Know Your Customer). KYC documents are processed securely and handled per our Privacy Policy. Failure to complete KYC when required will freeze withdrawal access until completion.</p>
      </Section>

      <Section title="11. Account Suspension & Appeals">
        <p>Your account may be suspended for violations of these terms. Suspended accounts may submit an appeal through the Appeals section. Appeals are first reviewed by our AI system within 24 hours and escalated to human review if necessary. We aim to resolve all appeals within 3 business days.</p>
        <p>Sellers may not create new accounts while under suspension. Doing so will result in permanent banning of all associated accounts and devices.</p>
      </Section>

      <Section title="12. Intellectual Property">
        <p>By uploading product images and descriptions, you grant TYT Marketplace a non-exclusive, royalty-free, worldwide license to use, display, and reproduce your content for platform operations, marketing, and promotional purposes.</p>
      </Section>

      <Section title="13. Indemnification">
        <p>You agree to indemnify and hold harmless TYT Marketplace, its officers, directors, employees, and agents from any claims, damages, or expenses (including legal fees) arising from your listings, sales, or any violation of these terms.</p>
      </Section>

      <Section title="14. Contact">
        <p>For seller support: sellers@tytmarketplace.com | payouts@tytmarketplace.com</p>
      </Section>
    </div>
  );
}

function PrivacyPolicy() {
  return (
    <div>
      <p className="text-xs text-muted-foreground mb-4">Last updated: June 2025 · TYT Marketplace Privacy Policy</p>

      <Section title="1. Who We Are">
        <p>TYT Marketplace ("we", "us", "our") operates the TYT Marketplace platform, providing a peer-to-peer marketplace for buying and selling goods. This Privacy Policy explains how we collect, use, store, share, and protect your personal information when you use our Platform.</p>
        <p>By using TYT Marketplace, you consent to the practices described in this Policy. This policy complies with GDPR (EU), NDPR (Nigeria), POPIA (South Africa), PDPA (Thailand/Malaysia), PDPL (Saudi Arabia), and other applicable data protection regulations.</p>
      </Section>

      <Section title="2. Information We Collect">
        <p><strong>Account Information:</strong> Name, email address, username (handle), password (hashed), country, profile photo, bio, phone number, website.</p>
        <p><strong>Identity Verification (KYC):</strong> Government-issued ID, selfie photo, address proof. Stored securely and used only for verification purposes.</p>
        <p><strong>Transaction Data:</strong> Order details, payment references, wallet balances, transaction history, PayPal email, Paystack references.</p>
        <p><strong>Device & Technical Data:</strong> Device fingerprint (for fraud prevention), IP address, browser type, operating system, session data, device registration timestamps.</p>
        <p><strong>Location Data:</strong> Your approximate location (from IP), and precise location if you choose to add it to listings or your profile.</p>
        <p><strong>Communication Data:</strong> Messages sent through our platform (monitored for safety; see Section 5).</p>
        <p><strong>Usage Data:</strong> Pages visited, products viewed, search queries, click patterns, time spent on platform.</p>
        <p><strong>User-Generated Content:</strong> Product listings, descriptions, images, reviews, appeal texts.</p>
      </Section>

      <Section title="3. How We Use Your Information">
        <p><strong>Account Management:</strong> To create and maintain your account, authenticate your identity, and prevent unauthorized access.</p>
        <p><strong>Transaction Processing:</strong> To process payments, manage orders, credit seller wallets, and handle disputes.</p>
        <p><strong>Security & Fraud Prevention:</strong> Device fingerprinting detects multi-account abuse. IP geolocation aids fraud detection. Login anomalies trigger OTP verification. AI moderation flags harmful content.</p>
        <p><strong>Personalization:</strong> To display prices in your local currency, show relevant listings, and tailor search results to your preferences.</p>
        <p><strong>Communication:</strong> To send order confirmations, account alerts, security notifications, and (with your consent) promotional emails.</p>
        <p><strong>Legal Compliance:</strong> To comply with applicable laws, respond to law enforcement requests, and enforce our Terms of Service.</p>
        <p><strong>Platform Improvement:</strong> Anonymized usage data helps us improve features, fix bugs, and optimize performance.</p>
      </Section>

      <Section title="4. Data Sharing">
        <p>We do not sell your personal data to third parties for marketing. We share data only in the following circumstances:</p>
        <ul className="list-disc list-inside space-y-1 ml-2">
          <li><strong>With Sellers/Buyers:</strong> Your shipping name and address are shared with the seller when an order is placed. Sellers' public profile info is visible to all users.</li>
          <li><strong>Payment Processors:</strong> PayPal and Paystack receive necessary transaction data to process payments. Their privacy policies apply to data they receive.</li>
          <li><strong>Infrastructure Providers:</strong> Supabase (database & auth), Groq (AI moderation — content text only, no personal identifiers). All providers are contractually bound to data protection standards.</li>
          <li><strong>Legal Authorities:</strong> We may disclose data to law enforcement, courts, or regulators when legally required or to protect against fraud and harm.</li>
          <li><strong>Business Transfers:</strong> In the event of a merger or acquisition, user data may be transferred to the acquiring entity, subject to the same privacy protections.</li>
        </ul>
      </Section>

      <Section title="5. AI Moderation & Message Monitoring">
        <p>To maintain platform safety, all messages and product listing content are passed through our AI moderation system (Groq/LLaMA model). This system analyzes text content only — it does not receive your name, email, or other personal identifiers alongside message content.</p>
        <p>Flagged content is reviewed by our safety team. Content found to violate our policies may result in content removal, account warnings, or suspension. You may appeal moderation decisions through our Appeals system.</p>
      </Section>

      <Section title="6. Data Retention">
        <p>We retain your data for as long as your account is active or as needed to provide services. Specifically:</p>
        <ul className="list-disc list-inside space-y-1 ml-2">
          <li>Account data: until account deletion + 90 days</li>
          <li>Transaction records: 7 years (tax/legal compliance)</li>
          <li>Message data: 2 years from creation</li>
          <li>Device fingerprints: 12 months from last login</li>
          <li>KYC documents: deleted within 30 days of verification completion</li>
        </ul>
        <p className="mt-2">After account deletion, personal data is anonymized within 90 days. Anonymized analytics data may be retained indefinitely.</p>
      </Section>

      <Section title="7. Your Rights">
        <p>Depending on your jurisdiction, you have the right to:</p>
        <ul className="list-disc list-inside space-y-1 ml-2">
          <li><strong>Access:</strong> Request a copy of all data we hold about you</li>
          <li><strong>Rectification:</strong> Correct inaccurate personal data</li>
          <li><strong>Erasure:</strong> Request deletion of your data (subject to legal retention requirements)</li>
          <li><strong>Portability:</strong> Receive your data in a structured, machine-readable format</li>
          <li><strong>Objection:</strong> Object to processing of your data for marketing or profiling</li>
          <li><strong>Restriction:</strong> Request that we restrict processing of your data</li>
          <li><strong>Withdraw Consent:</strong> Withdraw any consent you've given at any time</li>
        </ul>
        <p className="mt-2">To exercise any of these rights, email privacy@tytmarketplace.com. We will respond within 30 days.</p>
      </Section>

      <Section title="8. Cookies & Tracking">
        <p>We use localStorage and sessionStorage (not traditional cookies) to maintain your session, store currency preferences, and cache exchange rates. We do not use third-party advertising cookies or tracking pixels. Our analytics are privacy-respecting and do not include personal identifiers.</p>
      </Section>

      <Section title="9. Data Security">
        <p>We implement industry-standard security measures including: TLS encryption for all data in transit, AES-256 encryption for sensitive data at rest, row-level security on all database tables, rate limiting and brute-force protection on all endpoints, regular security audits.</p>
        <p>In the event of a data breach affecting your rights, we will notify you within 72 hours of discovery as required by applicable law.</p>
      </Section>

      <Section title="10. International Data Transfers">
        <p>Your data may be processed in countries outside your own, including the EU, US, and Singapore (Supabase infrastructure). We ensure adequate protection through standard contractual clauses and equivalent safeguards where required.</p>
      </Section>

      <Section title="11. Children's Privacy">
        <p>Our Platform is not intended for users under 18. We do not knowingly collect data from minors. If we discover we have inadvertently collected data from a minor, we will delete it immediately. Parents who believe their child has registered on our Platform should contact privacy@tytmarketplace.com.</p>
      </Section>

      <Section title="12. Changes to This Policy">
        <p>We may update this Privacy Policy periodically. Significant changes will be communicated via email or in-app notification. Continued use of the Platform after changes constitutes acceptance of the updated Policy.</p>
      </Section>

      <Section title="13. Contact & DPO">
        <p>Data Protection Officer: privacy@tytmarketplace.com</p>
        <p>General enquiries: support@tytmarketplace.com</p>
        <p>Registered address: TYT Marketplace Ltd.</p>
      </Section>
    </div>
  );
}

export default function TermsPage() {
  const [, setLocation] = useLocation();
  const [tab, setTab] = useState<Tab>('buyer');
  const params = new URLSearchParams(typeof window !== 'undefined' ? window.location.search : '');
  const initialTab = (params.get('tab') as Tab) ?? 'buyer';

  useState(() => { setTab(initialTab); });

  return (
    <div className="min-h-screen bg-background">
      <div className="sticky top-0 z-10 bg-background/95 backdrop-blur-sm border-b border-border">
        <div className="max-w-3xl mx-auto px-4 py-4 flex items-center gap-3">
          <button onClick={() => setLocation(-1 as unknown as string)} className="w-9 h-9 flex items-center justify-center rounded-xl hover:bg-secondary transition-colors">
            <ArrowLeft size={20} />
          </button>
          <h1 className="text-lg font-bold text-foreground">Legal</h1>
        </div>

        <div className="max-w-3xl mx-auto px-4 pb-0 flex gap-1">
          {TABS.map(t => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={cn(
                'flex items-center gap-1.5 px-3 py-2 text-sm font-medium rounded-t-lg border-b-2 transition-colors',
                tab === t.id
                  ? 'border-primary text-primary bg-primary/5'
                  : 'border-transparent text-muted-foreground hover:text-foreground hover:bg-secondary/60'
              )}
            >
              <t.icon size={14} />
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div className="max-w-3xl mx-auto px-4 py-6">
        {tab === 'buyer' && <BuyerTerms />}
        {tab === 'seller' && <SellerTerms />}
        {tab === 'privacy' && <PrivacyPolicy />}
      </div>
    </div>
  );
}
