export type ProductUnit = 'UN' | 'PC' | 'KG' | 'L' | 'CX' | 'PAR';
export type BusinessNiche = 'geral' | 'roupas' | 'conveniencia' | 'servicos';
export type ProductItemType = 'produto' | 'servico';

export interface Product {
  id: string;
  sku: string;
  name: string;
  category: string;
  variant: string;
  unit: ProductUnit;
  price: number;
  cost: number;
  stock: number;
  minStock: number;
  active: boolean;
  updatedAt: string;
  itemType?: ProductItemType;
  size?: string;
  color?: string;
  brand?: string;
  expiresAt?: string;
}

export interface CartItem {
  productId: string;
  sku: string;
  name: string;
  variant: string;
  unit: ProductUnit;
  unitPrice: number;
  quantity: number;
  discount: number;
}

export type PaymentMethod = 'dinheiro' | 'pix' | 'debito' | 'credito' | 'conta' | 'outro';

export interface PaymentEntry {
  method: PaymentMethod;
  amount: number;
}

export type DiscountType = 'valor' | 'percentual';

export interface Sale {
  id: string;
  receiptNumber: number;
  createdAt: string;
  items: CartItem[];
  subtotal: number;
  discountType: DiscountType;
  discountValue: number;
  discountTotal: number;
  couponCode?: string;
  total: number;
  payments: PaymentEntry[];
  amountTendered: number;
  changeGiven: number;
  customerId?: string;
  customerName: string;
  customerDoc: string;
  accountDueDate?: string;
  notes: string;
  shiftId: string | null;
  operatorName: string;
  status: 'concluida' | 'cancelada';
  canceledAt?: string;
  nfse?: NfseRecord;
}

export interface CustomerAccount {
  id: string;
  name: string;
  phone: string;
  documentId: string;
  creditLimit: number;
  balance: number;
  notes: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export type CustomerTransactionType = 'compra' | 'pagamento' | 'ajuste';

export interface CustomerTransaction {
  id: string;
  customerId: string;
  type: CustomerTransactionType;
  amount: number;
  paymentMethod?: Exclude<PaymentMethod, 'conta'>;
  description: string;
  saleId?: string;
  receiptNumber?: number;
  dueDate?: string;
  createdAt: string;
  operatorName: string;
}

export type CashMovementType = 'suprimento' | 'sangria';

export interface CashMovement {
  id: string;
  type: CashMovementType;
  amount: number;
  reason: string;
  createdAt: string;
  operatorName: string;
}

export interface CashShift {
  id: string;
  openedAt: string;
  closedAt?: string;
  operatorName: string;
  openingBalance: number;
  movements: CashMovement[];
  countedCash?: number;
  expectedCash?: number;
  difference?: number;
  status: 'aberto' | 'fechado';
  notes?: string;
}

export type StorePreset = 'neutro' | 'roupas' | 'conveniencia' | 'vazio';

export type ReturnRefundMethod = 'dinheiro' | 'pix' | 'cartao' | 'credito_loja';

export interface ReturnItemEntry {
  productId: string;
  sku: string;
  name: string;
  variant: string;
  quantity: number;
  unitPrice: number;
  totalRefund: number;
  restock: boolean;
}

export interface SaleReturn {
  id: string;
  returnNumber: number;
  saleId: string;
  receiptNumber: number;
  createdAt: string;
  operatorName: string;
  customerId?: string;
  customerName: string;
  items: ReturnItemEntry[];
  totalRefund: number;
  refundMethod: ReturnRefundMethod;
  reason: string;
}

export interface NfseRecord {
  id: string;
  status: 'pending' | 'unknown' | 'issued' | 'rejected' | 'canceled';
  nfseNumber?: string;
  accessKey?: string;
  pdfUrl?: string;
  xmlUrl?: string;
  lookupUrl?: string;
  errors?: string[];
  updatedAt: string;
}

export interface NfseSettings {
  enabled: boolean;
  environment: 'homologation' | 'production';
  pfxPath: string;
  pfxPassword: string;
  providerCnpj: string;
  cityCode: string;
  taxRegime: 'mei' | 'simples';
  simplesRate: number;
  dpsSerie: string;
  nextDpsNumber: number;
  defaultServiceCode: string;
  defaultNbsCode: string;
  apiUrl?: string;
  authToken?: string;
}

export interface StoreSettings {
  storeName: string;
  documentId: string;
  phone: string;
  address: string;
  receiptFooter: string;
  operatorName: string;
  soundEnabled: boolean;
  allowNegativeStock: boolean;
  theme: 'light' | 'dark';
  nextReceiptNumber: number;
  presetApplied: StorePreset;
  businessNiche?: BusinessNiche;
  nfse?: NfseSettings;
}

export interface DiscountCoupon {
  id: string;
  code: string;
  description: string;
  discountType: DiscountType;
  discountValue: number;
  minOrderValue: number;
  maxUses: number;
  usedCount: number;
  expiresAt?: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export type ActiveTab =
  | 'dashboard'
  | 'pdv'
  | 'produtos'
  | 'etiquetas'
  | 'clientes'
  | 'cupons'
  | 'caixa'
  | 'historico'
  | 'configuracoes';

export interface LabelQueueItem {
  id: string;
  productId?: string;
  sku: string;
  name: string;
  variant: string;
  price: number;
  quantity: number;
}

export type UserRole = 'admin' | 'operador';

export interface UserAccount {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  passwordSalt: string;
  role: UserRole;
  active: boolean;
  mustChangePassword: boolean;
  createdAt: string;
  updatedAt: string;
  lastLoginAt?: string;
}

export interface AuthSession {
  id: 'current';
  userId: string;
  email: string;
  name: string;
  role: UserRole;
  rememberMe: boolean;
  loggedInAt: string;
}

export interface BackupPayload {
  version: number;
  exportedAt: string;
  settings: StoreSettings;
  products: Product[];
  sales: Sale[];
  shifts: CashShift[];
  customers?: CustomerAccount[];
  customerTransactions?: CustomerTransaction[];
  coupons?: DiscountCoupon[];
  returns?: SaleReturn[];
  users?: UserAccount[];
}
